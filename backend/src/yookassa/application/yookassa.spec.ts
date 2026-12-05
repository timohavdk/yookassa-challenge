import { ApiException } from '../../common/api.exception';
import { expectCode } from '../../../test/expect-api-error';
import { FakeYooKassaMcp, MemoryYooKassaShops } from '../../../test/yookassa-fakes';
import { SecretBox } from '../../bot/domain/secret-box';
import {
  INVALID_TOKEN_CODE,
  MCP_TOOLS_MISSING_CODE,
  YOOKASSA_INSTRUCTION_URL,
  maskMcpToken,
} from '../contract';
import { GetYooKassa } from './get-yookassa';
import { SaveYooKassa } from './save-yookassa';
import { StoredYooKassaReadiness } from './stored-yookassa-readiness';
import { VerifyYooKassa } from './verify-yookassa';
import { YooKassaEvents } from './yookassa-events';
import { McpToolCall } from './mcp-tool-call';
import { McpPaymentGateway } from '../../invoices/infrastructure/mcp-payment-gateway';

const TOKEN = 'test_SuperSecretKeyValue1234';
const OTHER = 'live_OtherSecretKeyValue5678';

describe('подключение ЮKassa токеном MCP', () => {
  const box = new SecretBox(Buffer.alloc(32, 7));
  let shops: MemoryYooKassaShops;
  let mcp: FakeYooKassaMcp;
  let events: YooKassaEvents;
  let verify: VerifyYooKassa;
  let save: SaveYooKassa;
  let readiness: StoredYooKassaReadiness;
  const seen: { status: string }[] = [];

  beforeEach(() => {
    shops = new MemoryYooKassaShops();
    mcp = new FakeYooKassaMcp();
    events = new YooKassaEvents();
    mcp.allow(TOKEN);
    mcp.allow(OTHER);
    verify = new VerifyYooKassa(mcp);
    save = new SaveYooKassa(shops, mcp, box, events);
    readiness = new StoredYooKassaReadiness(shops, box, events);
    seen.length = 0;
    events.subscribe('biz-1', (event) => seen.push(event));
  });

  it('masks the token and rejects an empty token before calling MCP', async () => {
    expect(maskMcpToken(TOKEN)).toBe('test****1234');
    expect(maskMcpToken(TOKEN)).not.toContain('SuperSecret');
    await expectCode(verify.execute('biz-1', { mcpToken: 'bad token' }), 422, 'invalid_mcp_token');
    expect(mcp.calls).toHaveLength(0);
    expect(shops.rows).toHaveLength(0);
  });

  it('lists payment tools without saving', async () => {
    await expect(verify.execute('biz-1', credentials())).resolves.toEqual({
      tokenMask: 'test****1234',
      tools: expect.arrayContaining(['create_payment', 'get_payment']),
    });
    expect(shops.rows).toHaveLength(0);
    expect(mcp.calls).toEqual(['tools/list']);
  });

  it('points an invalid token to the instruction and does not save it', async () => {
    const error = await rejected(verify.execute('biz-1', credentials('missing-token')));
    expect(error).toMatchObject({
      code: INVALID_TOKEN_CODE,
      instructionUrl: YOOKASSA_INSTRUCTION_URL,
    });
    expect(JSON.stringify(error)).not.toContain('missing-token');
    expect(shops.rows).toHaveLength(0);
  });

  it('rejects a token whose tool list has no payment tools', async () => {
    mcp.tools = ['get_refund'];
    await expectCode(verify.execute('biz-1', credentials()), 422, MCP_TOOLS_MISSING_CODE);
    expect(shops.rows).toHaveLength(0);
  });

  it('stores only the encrypted token and reports the connection', async () => {
    const view = await save.execute('biz-1', credentials());
    expect(view).toEqual({
      status: 'connected',
      tokenMask: 'test****1234',
    });
    expect(JSON.stringify(view)).not.toContain('SuperSecret');
    const row = shops.rows[0];
    expect(row?.secretCiphertext).not.toContain(TOKEN);
    expect(box.open(row?.secretCiphertext ?? '')).toBe(TOKEN);
    expect(seen).toEqual([{ status: 'connected' }]);
    await expect(new GetYooKassa(shops).execute('biz-1')).resolves.toEqual({
      status: 'connected',
      tokenMask: 'test****1234',
    });
  });

  it('does not replace the stored token until save', async () => {
    await save.execute('biz-1', credentials());
    const checked = await verify.execute('biz-1', credentials(OTHER));
    expect(checked.tokenMask).toBe(maskMcpToken(OTHER));
    expect(box.open(shops.rows[0]?.secretCiphertext ?? '')).toBe(TOKEN);

    const replaced = await save.execute('biz-1', credentials(OTHER));
    expect(replaced.tokenMask).toBe(maskMcpToken(OTHER));
    expect(box.open(shops.rows[0]?.secretCiphertext ?? '')).toBe(OTHER);
    expect(shops.rows).toHaveLength(1);
  });

  it('keeps a saved token connected without calling MCP, and blocks invoicing after a rejected payment call', async () => {
    await save.execute('biz-1', credentials());
    mcp.unauthorized = true;
    const calls = mcp.calls.length;
    await expect(readiness.forBusiness('biz-1')).resolves.toEqual({
      connected: true,
      receiptsEnabled: false,
    });
    expect(mcp.calls).toHaveLength(calls);
    expect(shops.rows[0]?.status).toBe('connected');

    const gateway = new McpPaymentGateway(new McpToolCall(shops, mcp, box, events));
    await expect(gateway.getPayment('biz-1', 'pay_1')).rejects.toMatchObject({ disconnected: true });
    expect(shops.rows[0]?.status).toBe('disconnected');
    expect(seen).toContainEqual({ status: 'disconnected' });

    const afterReject = mcp.calls.length;
    await expect(readiness.forBusiness('biz-1')).resolves.toEqual({
      connected: false,
      receiptsEnabled: false,
    });
    expect(mcp.calls).toHaveLength(afterReject);

    mcp.unauthorized = false;
    mcp.allow('test_RotatedSecretKey9999');
    await save.execute('biz-1', credentials('test_RotatedSecretKey9999'));
    await expect(readiness.forBusiness('biz-1')).resolves.toEqual({
      connected: true,
      receiptsEnabled: false,
    });
  });

  it('keeps the connection when MCP does not answer a payment call', async () => {
    await save.execute('biz-1', credentials());
    mcp.down = true;
    const gateway = new McpPaymentGateway(new McpToolCall(shops, mcp, box, events));
    await expect(gateway.getPayment('biz-1', 'pay_1')).rejects.toMatchObject({ disconnected: false });
    expect(shops.rows[0]?.status).toBe('connected');
    await expect(readiness.forBusiness('biz-1')).resolves.toEqual({
      connected: true,
      receiptsEnabled: false,
    });
  });

  it('shows an empty connection before the token is saved', async () => {
    await expect(new GetYooKassa(shops).execute('biz-1')).resolves.toEqual({
      status: 'empty',
      tokenMask: '',
    });
    await expect(readiness.forBusiness('biz-1')).resolves.toEqual({
      connected: false,
      receiptsEnabled: false,
    });
    expect(mcp.calls).toHaveLength(0);
  });

  it('creates a payment and reads it through MCP without putting the token in the result', async () => {
    await save.execute('biz-1', credentials());
    const gateway = new McpPaymentGateway(new McpToolCall(shops, mcp, box, events));
    const created = await gateway.createPayment({
      businessId: 'biz-1',
      idempotencyKey: 'draft-1',
      amount: '10.00',
      description: 'Тест оплаты через MCP',
    });
    expect(created).toEqual({
      ok: true,
      paymentId: 'pay_1',
      confirmationUrl: 'https://yookassa.ru/checkout/pay_1',
      expiresAt: null,
    });
    expect(JSON.stringify(created)).not.toContain('SuperSecret');
    await expect(gateway.getPayment('biz-1', 'pay_1')).resolves.toMatchObject({ status: 'succeeded' });
    expect(mcp.calls).toContain('create_payment');
    expect(mcp.calls).toContain('get_payment');
  });
});

function credentials(mcpToken = TOKEN) {
  return { mcpToken };
}

async function rejected(promise: Promise<unknown>): Promise<Record<string, unknown>> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiException);
    return (error as ApiException).getResponse() as Record<string, unknown>;
  }
  throw new Error('expected a rejection');
}

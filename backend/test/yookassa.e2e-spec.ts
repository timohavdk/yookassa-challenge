import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';
import { SecretBox } from '../src/bot/domain/secret-box';
import { YOOKASSA_READINESS } from '../src/invoices/application/yookassa-readiness';
import { McpToolCall } from '../src/yookassa/application/mcp-tool-call';
import { McpUnauthorized } from '../src/yookassa/application/yookassa-mcp';
import { YOOKASSA_INSTRUCTION_URL, maskMcpToken } from '../src/yookassa/contract';
import { YooKassaConnectionOrm } from '../src/yookassa/infrastructure/persistence/yookassa-connection.orm-entity';
import { FakeTelegram } from './bot-fakes';
import { createTelegramApp, e2eSessions, resetDatabase } from './e2e-app';
import { FakeYooKassaMcp } from './yookassa-fakes';

const TOKEN = 'test_SuperSecretKeyValue1234';
const OTHER = 'live_OtherSecretKeyValue5678';

describe('yookassa connection', () => {
  const telegram = new FakeTelegram();
  const yookassa = new FakeYooKassaMcp();
  const box = new SecretBox(Buffer.from(
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    'hex',
  ));
  let app: INestApplication;
  let sessions: ReturnType<typeof e2eSessions>;
  let rows: Repository<YooKassaConnectionOrm>;

  beforeAll(async () => {
    app = await createTelegramApp(telegram, undefined, yookassa);
    sessions = e2eSessions(app, 'yk');
    rows = app.get(getRepositoryToken(YooKassaConnectionOrm));
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  beforeEach(async () => {
    yookassa.calls.length = 0;
    yookassa.unauthorized = false;
    yookassa.down = false;
    yookassa.tools = ['create_payment', 'get_payment', 'get_refunds_list'];
    yookassa.allow(TOKEN);
    yookassa.allow(OTHER);
    await resetDatabase(app);
  });

  it('requires a session and rejects an invalid token with a link to the instruction', async () => {
    const anonymous = await request(app.getHttpServer()).post('/yookassa/verify').send(credentials());
    expect(anonymous.status).toBe(401);

    const { cookie } = await sessions.openSession();
    const owner = sessions.withSession(cookie);
    const invalid = await owner.post('/yookassa/verify').send(credentials('not-a-token'));
    expect(invalid.status).toBe(422);
    expect(invalid.body).toMatchObject({
      code: 'invalid_token',
      instructionUrl: YOOKASSA_INSTRUCTION_URL,
    });
    expect(JSON.stringify(invalid.body)).not.toContain('not-a-token');
    expect(await rows.count()).toBe(0);

    const empty = await owner.get('/yookassa');
    expect(empty.body).toEqual({ status: 'empty', tokenMask: '' });
  });

  it('checks tools/list, saves the encrypted token and does not change the shop settings', async () => {
    const { cookie, businessId } = await sessions.openSession();
    const owner = sessions.withSession(cookie);
    const verified = await owner.post('/yookassa/verify').send(credentials());
    expect(verified.status).toBe(200);
    expect(verified.body.tokenMask).toBe(maskMcpToken(TOKEN));
    expect(verified.body.tools).toEqual(expect.arrayContaining(['create_payment', 'get_payment']));
    expect(await rows.count()).toBe(0);
    expect(yookassa.calls).toEqual(['tools/list']);

    const saved = await owner.post('/yookassa').send(credentials());
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({
      status: 'connected',
      tokenMask: maskMcpToken(TOKEN),
    });
    expect(JSON.stringify(saved.body)).not.toContain('SuperSecret');
    expect(yookassa.calls).toEqual(['tools/list', 'tools/list']);

    const row = await rows.findOneByOrFail({ businessId });
    expect(row.secretCiphertext).not.toContain(TOKEN);
    expect(box.open(row.secretCiphertext)).toBe(TOKEN);
    expect(row).not.toHaveProperty('shopId');

    const onboarding = await owner.get('/onboarding/status');
    expect(onboarding.body.steps).toContainEqual({ id: 'yookassa', done: true });

    const current = await owner.get('/yookassa');
    expect(current.body.tokenMask).toBe(maskMcpToken(TOKEN));
    expect(JSON.stringify(current.body)).not.toContain(TOKEN);
  });

  it('disconnects a revoked token and accepts a new MCP token', async () => {
    const { cookie, businessId } = await sessions.openSession();
    const owner = sessions.withSession(cookie);
    expect((await owner.post('/yookassa').send(credentials())).status).toBe(200);

    yookassa.unauthorized = true;
    const readiness = app.get(YOOKASSA_READINESS);
    await expect(readiness.forBusiness(businessId)).resolves.toEqual({
      connected: true,
      receiptsEnabled: false,
    });
    expect((await owner.get('/yookassa')).body.status).toBe('connected');
    await expect(app.get(McpToolCall).execute(businessId, 'get_payment', { id: 'pay_1' }))
      .rejects.toBeInstanceOf(McpUnauthorized);
    await expect(readiness.forBusiness(businessId)).resolves.toEqual({
      connected: false,
      receiptsEnabled: false,
    });
    const disconnected = await owner.get('/yookassa');
    expect(disconnected.body.status).toBe('disconnected');
    const onboarding = await owner.get('/onboarding/status');
    expect(onboarding.body.steps).toContainEqual({ id: 'yookassa', done: false });

    yookassa.unauthorized = false;
    yookassa.allow('test_RotatedSecretKey9999');
    const checked = await owner.post('/yookassa/verify').send(credentials('test_RotatedSecretKey9999'));
    expect(checked.status).toBe(200);
    expect((await rows.findOneByOrFail({ businessId })).status).toBe('disconnected');
    const rotated = await owner.post('/yookassa').send(credentials('test_RotatedSecretKey9999'));
    expect(rotated.status).toBe(200);
    const row = await rows.findOneByOrFail({ businessId });
    expect(row.status).toBe('connected');
    expect(box.open(row.secretCiphertext)).toBe('test_RotatedSecretKey9999');
    expect((await owner.get('/onboarding/status')).body.steps).toContainEqual({ id: 'yookassa', done: true });
  });
});

function credentials(mcpToken = TOKEN) {
  return { mcpToken };
}

import { expectCode } from '../../../test/expect-api-error';
import { FakeYooKassa, MemoryYooKassaShops } from '../../../test/yookassa-fakes';
import { SecretBox } from '../../bot/domain/secret-box';
import {
  INVALID_KEY_CODE,
  MODE_MISMATCH_CODE,
  RECEIPTS_NOTICE,
  SHOP_CHANGE_CODE,
  YOOKASSA_INSTRUCTION_URL,
  maskSecretKey,
} from '../contract';
import { GetYooKassa } from './get-yookassa';
import { SaveYooKassa } from './save-yookassa';
import { ShopProfile } from './yookassa-api';
import { YooKassaEvents } from './yookassa-events';
import { StoredYooKassaReadiness } from './stored-yookassa-readiness';
import { VerifyYooKassa } from './verify-yookassa';

const SECRET = 'test_SuperSecretKeyValue1234';
const OTHER_SECRET = 'live_OtherSecretKeyValue5678';
const SHOP: ShopProfile = {
  shopId: '123456',
  shopName: 'Пекарня Север',
  mode: 'test',
  receiptsEnabled: true,
};
const OTHER: ShopProfile = {
  shopId: '654321',
  shopName: 'Другой магазин',
  mode: 'live',
  receiptsEnabled: false,
};

describe('подключение ЮKassa', () => {
  const box = new SecretBox(Buffer.alloc(32, 7));
  let shops: MemoryYooKassaShops;
  let api: FakeYooKassa;
  let events: YooKassaEvents;
  let verify: VerifyYooKassa;
  let save: SaveYooKassa;
  let readiness: StoredYooKassaReadiness;
  const seen: { status: string }[] = [];

  beforeEach(() => {
    shops = new MemoryYooKassaShops();
    api = new FakeYooKassa();
    events = new YooKassaEvents();
    api.allow(SECRET, SHOP);
    api.allow(OTHER_SECRET, OTHER);
    verify = new VerifyYooKassa(shops, api, box, events);
    save = new SaveYooKassa(shops, api, box, events);
    readiness = new StoredYooKassaReadiness(shops, api, box, events);
    seen.length = 0;
    events.subscribe('biz-1', (event) => seen.push(event));
  });

  it('masks the secret and rejects an empty shop id before calling YooKassa', async () => {
    expect(maskSecretKey(SECRET)).toBe('test****1234');
    expect(maskSecretKey(SECRET)).not.toContain('SuperSecret');
    await expectCode(verify.execute('biz-1', { shopId: 'abc', secretKey: SECRET, mode: 'test' }), 422, 'invalid_shop_id');
    expect(api.calls).toHaveLength(0);
    expect(shops.rows).toHaveLength(0);
  });

  it('returns the shop name and the receipts notice without saving', async () => {
    await expect(verify.execute('biz-1', credentials())).resolves.toEqual({
      shopId: '123456',
      shopName: 'Пекарня Север',
      mode: 'test',
      receiptsEnabled: true,
      receiptsNotice: RECEIPTS_NOTICE,
    });
    expect(shops.rows).toHaveLength(0);
  });

  it('points an invalid key to the instruction and does not save it', async () => {
    const error = await rejected(verify.execute('biz-1', credentials('missing-key')));
    expect(error).toMatchObject({
      code: INVALID_KEY_CODE,
      instructionUrl: YOOKASSA_INSTRUCTION_URL,
    });
    expect(JSON.stringify(error)).not.toContain('missing-key');
    expect(shops.rows).toHaveLength(0);
  });

  it('rejects a live key for a test shop', async () => {
    await expectCode(
      verify.execute('biz-1', { shopId: '123456', secretKey: SECRET, mode: 'live' }),
      422,
      MODE_MISMATCH_CODE,
    );
    expect(shops.rows).toHaveLength(0);
  });

  it('stores only the encrypted key and reports the shop as connected', async () => {
    const view = await save.execute('biz-1', credentials());
    expect(view).toMatchObject({
      status: 'connected',
      shopId: '123456',
      shopName: 'Пекарня Север',
      mode: 'test',
      receiptsEnabled: true,
      secretKeyMask: 'test****1234',
    });
    expect(JSON.stringify(view)).not.toContain('SuperSecret');
    const row = shops.rows[0];
    expect(row?.secretCiphertext).not.toContain(SECRET);
    expect(box.open(row?.secretCiphertext ?? '')).toBe(SECRET);
    expect(seen).toEqual([{ status: 'connected' }]);
    await expect(new GetYooKassa(shops).execute('biz-1')).resolves.toMatchObject({
      status: 'connected',
      secretKeyMask: 'test****1234',
    });
  });

  it('refuses another shop and replaces the key of the same shop', async () => {
    await save.execute('biz-1', credentials());
    await expectCode(verify.execute('biz-1', {
      shopId: OTHER.shopId,
      secretKey: OTHER_SECRET,
      mode: 'live',
    }), 409, SHOP_CHANGE_CODE);
    expect(shops.rows).toHaveLength(1);
    expect(shops.rows[0]?.shopId).toBe('123456');

    api.allow('test_RotatedSecretKey9999', SHOP);
    const replaced = await verify.execute('biz-1', credentials('test_RotatedSecretKey9999'));
    expect(replaced.shopName).toBe('Пекарня Север');
    expect(box.open(shops.rows[0]?.secretCiphertext ?? '')).toBe('test_RotatedSecretKey9999');
    expect(shops.rows[0]?.status).toBe('connected');
  });

  it('disconnects the shop when the stored key is rejected and blocks invoicing', async () => {
    await save.execute('biz-1', credentials());
    api.unauthorized = true;
    await expect(readiness.forBusiness('biz-1')).resolves.toEqual({
      connected: false,
      receiptsEnabled: false,
    });
    expect(shops.rows[0]?.status).toBe('disconnected');
    expect(seen).toContainEqual({ status: 'disconnected' });

    api.unauthorized = false;
    const calls = api.calls.length;
    await expect(readiness.forBusiness('biz-1')).resolves.toEqual({
      connected: false,
      receiptsEnabled: false,
    });
    expect(api.calls).toHaveLength(calls);

    api.allow('test_RotatedSecretKey9999', SHOP);
    await verify.execute('biz-1', credentials('test_RotatedSecretKey9999'));
    await expect(readiness.forBusiness('biz-1')).resolves.toEqual({
      connected: true,
      receiptsEnabled: true,
    });
  });

  it('keeps the shop connected when YooKassa does not answer', async () => {
    await save.execute('biz-1', credentials());
    api.down = true;
    await expect(readiness.forBusiness('biz-1')).resolves.toEqual({
      connected: true,
      receiptsEnabled: true,
    });
    expect(shops.rows[0]?.status).toBe('connected');
  });

  it('shows an empty connection before the shop is saved', async () => {
    await expect(new GetYooKassa(shops).execute('biz-1')).resolves.toMatchObject({ status: 'empty' });
    await expect(readiness.forBusiness('biz-1')).resolves.toEqual({
      connected: false,
      receiptsEnabled: false,
    });
    expect(api.calls).toHaveLength(0);
  });
});

function credentials(secretKey = SECRET) {
  return { shopId: '123456', secretKey, mode: 'test' as const };
}

async function rejected(run: Promise<unknown>) {
  try {
    await run;
    throw new Error('expected rejection');
  } catch (error) {
    if (error instanceof Error && error.message === 'expected rejection') throw error;
    return (error as { getResponse(): unknown }).getResponse();
  }
}

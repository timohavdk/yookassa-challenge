import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';
import { SecretBox } from '../src/bot/domain/secret-box';
import { YOOKASSA_READINESS } from '../src/invoices/application/yookassa-readiness';
import { maskSecretKey } from '../src/yookassa/contract';
import { YooKassaConnectionOrm } from '../src/yookassa/infrastructure/persistence/yookassa-connection.orm-entity';
import { FakeTelegram } from './bot-fakes';
import { createTelegramApp, e2eSessions, resetDatabase } from './e2e-app';
import { FakeYooKassa } from './yookassa-fakes';

const SECRET = 'test_SuperSecretKeyValue1234';
const OTHER = 'live_OtherSecretKeyValue5678';

describe('yookassa connection', () => {
  const telegram = new FakeTelegram();
  const yookassa = new FakeYooKassa();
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
    yookassa.allow(SECRET, {
      shopId: '123456',
      shopName: 'Пекарня Север',
      mode: 'test',
      receiptsEnabled: true,
    });
    yookassa.allow(OTHER, {
      shopId: '654321',
      shopName: 'Другой',
      mode: 'live',
      receiptsEnabled: false,
    });
    await resetDatabase(app);
  });

  it('requires a session and rejects an invalid key with a link to the instruction', async () => {
    const anonymous = await request(app.getHttpServer()).post('/yookassa/verify').send(credentials());
    expect(anonymous.status).toBe(401);

    const { cookie } = await sessions.openSession();
    const owner = sessions.withSession(cookie);
    const invalid = await owner.post('/yookassa/verify').send(credentials('not-a-key'));
    expect(invalid.status).toBe(422);
    expect(invalid.body).toMatchObject({
      code: 'invalid_key',
      instructionUrl: 'https://yookassa.ru/my/merchant/integration/api-keys',
    });
    expect(JSON.stringify(invalid.body)).not.toContain('not-a-key');
    expect(await rows.count()).toBe(0);

    const empty = await owner.get('/yookassa');
    expect(empty.body).toMatchObject({ status: 'empty', secretKeyMask: '' });
  });

  it('checks the shop, saves the encrypted key and does not change the shop settings', async () => {
    const { cookie, businessId } = await sessions.openSession();
    const owner = sessions.withSession(cookie);
    const verified = await owner.post('/yookassa/verify').send(credentials());
    expect(verified.status).toBe(200);
    expect(verified.body).toEqual({
      shopId: '123456',
      shopName: 'Пекарня Север',
      mode: 'test',
      receiptsEnabled: true,
      receiptsNotice: expect.stringContaining('НДС'),
    });
    expect(await rows.count()).toBe(0);
    expect(yookassa.calls).toEqual(['me']);

    const saved = await owner.post('/yookassa').send(credentials());
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      status: 'connected',
      shopName: 'Пекарня Север',
      mode: 'test',
      receiptsEnabled: true,
      secretKeyMask: maskSecretKey(SECRET),
    });
    expect(JSON.stringify(saved.body)).not.toContain('SuperSecret');
    expect(yookassa.calls).toEqual(['me', 'me']);

    const row = await rows.findOneByOrFail({ businessId });
    expect(row.secretCiphertext).not.toContain(SECRET);
    expect(box.open(row.secretCiphertext)).toBe(SECRET);

    const onboarding = await owner.get('/onboarding/status');
    expect(onboarding.body.steps).toContainEqual({ id: 'yookassa', done: true });

    const current = await owner.get('/yookassa');
    expect(current.body.secretKeyMask).toBe(maskSecretKey(SECRET));
    expect(JSON.stringify(current.body)).not.toContain(SECRET);
  });

  it('blocks a different shop, disconnects a revoked key and accepts a new key of the same shop', async () => {
    const { cookie, businessId } = await sessions.openSession();
    const owner = sessions.withSession(cookie);
    expect((await owner.post('/yookassa').send(credentials())).status).toBe(200);

    const other = await owner.post('/yookassa/verify').send({
      shopId: '654321',
      secretKey: OTHER,
      mode: 'live',
    });
    expect(other.status).toBe(409);
    expect(other.body.code).toBe('shop_change_forbidden');
    expect((await rows.findOneByOrFail({ businessId })).shopId).toBe('123456');

    yookassa.unauthorized = true;
    const readiness = app.get(YOOKASSA_READINESS);
    await expect(readiness.forBusiness(businessId)).resolves.toEqual({
      connected: false,
      receiptsEnabled: false,
    });
    const disconnected = await owner.get('/yookassa');
    expect(disconnected.body.status).toBe('disconnected');
    const onboarding = await owner.get('/onboarding/status');
    expect(onboarding.body.steps).toContainEqual({ id: 'yookassa', done: false });

    yookassa.unauthorized = false;
    yookassa.allow('test_RotatedSecretKey9999', {
      shopId: '123456',
      shopName: 'Пекарня Север',
      mode: 'test',
      receiptsEnabled: true,
    });
    const rotated = await owner.post('/yookassa/verify').send(credentials('test_RotatedSecretKey9999'));
    expect(rotated.status).toBe(200);
    const row = await rows.findOneByOrFail({ businessId });
    expect(row.status).toBe('connected');
    expect(box.open(row.secretCiphertext)).toBe('test_RotatedSecretKey9999');
    expect((await owner.get('/onboarding/status')).body.steps).toContainEqual({ id: 'yookassa', done: true });
  });
});

function credentials(secretKey = SECRET) {
  return { shopId: '123456', secretKey, mode: 'test' };
}

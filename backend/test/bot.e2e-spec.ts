import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource, Repository } from 'typeorm';
import { AppModule } from '../src/app.module';
import { TELEGRAM_CLIENT } from '../src/bot/application/telegram-client';
import { maskBotToken } from '../src/bot/contract';
import { SecretBox } from '../src/bot/domain/secret-box';
import { hashWebhookSecret } from '../src/bot/domain/webhook-secret';
import { DialogMessageOrm } from '../src/bot/infrastructure/persistence/dialog-message.orm-entity';
import { DialogOrm } from '../src/bot/infrastructure/persistence/dialog.orm-entity';
import { TelegramBotOrm } from '../src/bot/infrastructure/persistence/telegram-bot.orm-entity';
import { configureApp } from '../src/configure-app';
import { e2eSessions } from './e2e-session';
import { FakeTelegram } from './memory-bot-store';

const TOKEN = '123456789:AAHci8qFakeTokenValue1234567890';
const OTHER = '987654321:BBHci8qOtherTokenValue1234567890';

describe('telegram bot', () => {
  const telegram = new FakeTelegram();
  const box = new SecretBox(Buffer.from(
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    'hex',
  ));
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let bots: Repository<TelegramBotOrm>;
  let dialogs: Repository<DialogOrm>;
  let messages: Repository<DialogMessageOrm>;
  let sessions: ReturnType<typeof e2eSessions>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TELEGRAM_CLIENT)
      .useValue(telegram)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    bots = app.get(getRepositoryToken(TelegramBotOrm));
    dialogs = app.get(getRepositoryToken(DialogOrm));
    messages = app.get(getRepositoryToken(DialogMessageOrm));
    sessions = e2eSessions(app, 'bot');
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  beforeEach(async () => {
    telegram.reset();
    telegram.allow(TOKEN, { id: '9001', name: 'Север', username: 'sever_bot' });
    telegram.allow(OTHER, { id: '9002', name: 'Другой', username: 'other_bot' });
    await app.get(DataSource).query(`
      TRUNCATE TABLE
        dialog_messages,
        telegram_updates,
        dialogs,
        telegram_bots,
        context_chunks,
        catalog_items,
        issued_invoice_lines,
        context_versions,
        email_tokens,
        sessions,
        businesses,
        users
      RESTART IDENTITY CASCADE
    `);
  });

  it('requires a session and rejects an invalid token with a link to the instruction', async () => {
    const anonymous = await request(server).post('/bot/verify').send({ token: TOKEN });
    expect(anonymous.status).toBe(401);

    const { cookie } = await sessions.openSession();
    const invalid = await sessions.withSession(cookie).post('/bot/verify').send({ token: 'bad' });
    expect(invalid.status).toBe(422);
    expect(invalid.body).toMatchObject({
      code: 'invalid_token',
      instructionUrl: 'https://t.me/BotFather',
    });

    const verified = await sessions.withSession(cookie).post('/bot/verify').send({ token: TOKEN });
    expect(verified.status).toBe(200);
    expect(verified.body).toEqual({
      telegramBotId: '9001',
      name: 'Север',
      username: 'sever_bot',
      link: 'https://t.me/sever_bot',
    });
  });

  it('connects the bot over webhook, masks the token and accepts a secret update', async () => {
    const { cookie, businessId } = await sessions.openSession();
    const owner = sessions.withSession(cookie);
    const emptyGreeting = await owner.post('/bot').send({ token: TOKEN, greeting: '  ' });
    expect(emptyGreeting.status).toBe(422);
    expect(emptyGreeting.body.code).toBe('greeting_invalid');
    expect(telegram.webhooks.size).toBe(0);

    const connected = await owner.post('/bot').send({
      token: TOKEN,
      greeting: 'Здравствуйте',
    });
    expect(connected.status).toBe(200);
    expect(connected.body).toMatchObject({
      status: 'connected',
      name: 'Север',
      username: 'sever_bot',
      link: 'https://t.me/sever_bot',
      greeting: 'Здравствуйте',
      tokenMask: maskBotToken(TOKEN),
    });
    expect(JSON.stringify(connected.body)).not.toContain('FakeTokenValue');

    const row = await bots.findOneByOrFail({ businessId });
    const hook = telegram.webhooks.get(TOKEN);
    expect(hook?.url).toBe(`https://hooks.example/telegram/webhook/${row.id}`);
    expect(row.tokenCiphertext).toBeTruthy();
    expect(row.tokenCiphertext).not.toContain(TOKEN);
    expect(box.open(row.tokenCiphertext ?? '')).toBe(TOKEN);
    expect(row.secretHash).toBe(hashWebhookSecret(hook?.secretToken ?? ''));
    expect(row.secretHash).not.toBe(hook?.secretToken);

    const again = await owner.post('/bot').send({ token: TOKEN, greeting: 'Ещё раз' });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('bot_already_connected');

    const onboarding = await owner.get('/onboarding/status');
    expect(onboarding.body.steps).toContainEqual({ id: 'bot', done: true });

    const missingSecret = await request(server)
      .post(`/telegram/webhook/${row.id}`)
      .send(startUpdate(1));
    expect(missingSecret.status).toBe(401);
    expect(missingSecret.body.code).toBe('invalid_secret');

    const accepted = await request(server)
      .post(`/telegram/webhook/${row.id}`)
      .set('X-Telegram-Bot-Api-Secret-Token', hook?.secretToken ?? '')
      .send(startUpdate(1));
    expect(accepted.status).toBe(200);
    expect(telegram.sent).toEqual([{ token: TOKEN, chatId: '77', text: 'Здравствуйте' }]);
    expect(await dialogs.count({ where: { businessId } })).toBe(1);
    expect(await messages.count({ where: { businessId } })).toBe(2);

    const duplicate = await request(server)
      .post(`/telegram/webhook/${row.id}`)
      .set('X-Telegram-Bot-Api-Secret-Token', hook?.secretToken ?? '')
      .send(startUpdate(1));
    expect(duplicate.status).toBe(200);
    expect(telegram.sent).toHaveLength(1);

    const current = await owner.get('/bot');
    expect(current.body.tokenMask).toBe(maskBotToken(TOKEN));
    expect(JSON.stringify(current.body)).not.toContain('FakeTokenValue');
  });

  it('refuses a bot owned by another account and a replacement, and keeps history after disconnect', async () => {
    const first = await sessions.openSession();
    const second = await sessions.openSession();
    const owner = sessions.withSession(first.cookie);
    const connected = await owner.post('/bot').send({
      token: TOKEN,
      greeting: 'Здравствуйте',
    });
    expect(connected.status).toBe(200);
    const row = await bots.findOneByOrFail({ businessId: first.businessId });
    const hook = telegram.webhooks.get(TOKEN);
    await request(server)
      .post(`/telegram/webhook/${row.id}`)
      .set('X-Telegram-Bot-Api-Secret-Token', hook?.secretToken ?? '')
      .send(startUpdate(4));
    expect(await messages.count({ where: { businessId: first.businessId } })).toBe(2);

    const taken = await sessions.withSession(second.cookie).post('/bot/verify').send({ token: TOKEN });
    expect(taken.status).toBe(409);
    expect(taken.body.code).toBe('bot_taken');

    const disconnected = await owner.delete('/bot');
    expect(disconnected.status).toBe(200);
    expect(disconnected.body).toMatchObject({
      status: 'disconnected',
      username: 'sever_bot',
      tokenMask: '',
    });
    expect(telegram.webhooks.size).toBe(0);
    expect(await dialogs.count({ where: { businessId: first.businessId } })).toBe(1);
    expect(await messages.count({ where: { businessId: first.businessId } })).toBe(2);

    const stale = await request(server)
      .post(`/telegram/webhook/${row.id}`)
      .set('X-Telegram-Bot-Api-Secret-Token', hook?.secretToken ?? '')
      .send(startUpdate(5));
    expect(stale.status).toBe(401);

    const replacement = await owner.post('/bot').send({
      token: OTHER,
      greeting: 'Здравствуйте',
    });
    expect(replacement.status).toBe(409);
    expect(replacement.body.code).toBe('bot_replacement_forbidden');

    const same = await owner.post('/bot').send({
      token: TOKEN,
      greeting: 'Снова здравствуйте',
    });
    expect(same.status).toBe(200);
    expect(same.body.greeting).toBe('Снова здравствуйте');
    expect(await dialogs.count({ where: { businessId: first.businessId } })).toBe(1);

    const off = await owner.get('/onboarding/status');
    expect(off.body.steps).toContainEqual({ id: 'bot', done: true });
    await owner.delete('/bot');
    const cleared = await owner.get('/onboarding/status');
    expect(cleared.body.steps).toContainEqual({ id: 'bot', done: false });
  });
});

function startUpdate(updateId: number) {
  return {
    update_id: updateId,
    message: {
      message_id: updateId,
      text: '/start',
      chat: { id: 77, type: 'private' },
      from: { id: 77, first_name: 'Анна', username: 'anna' },
    },
  };
}

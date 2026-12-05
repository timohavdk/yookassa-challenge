import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { get as httpGet, IncomingMessage, Server } from 'http';
import { AddressInfo } from 'net';
import request from 'supertest';
import { DataSource, Repository } from 'typeorm';
import { AppModule } from '../src/app.module';
import { TELEGRAM_CLIENT } from '../src/bot/application/telegram-client';
import { DIALOG_CHANGED_EVENT, TELEGRAM_TEXT_LIMIT } from '../src/bot/contract';
import { TelegramBotOrm } from '../src/bot/infrastructure/persistence/telegram-bot.orm-entity';
import { configureApp } from '../src/configure-app';
import { e2eSessions } from './e2e-session';
import { FakeTelegram } from './memory-bot-store';

const TOKEN = '123456789:AAHci8qFakeTokenValue1234567890';
const ANNA = { id: 77, first_name: 'Анна', username: 'anna' };
const BORIS = { id: 88, first_name: 'Борис', username: 'boris' };

type Client = typeof ANNA;
type Deliver = (update: Record<string, unknown>) => Promise<request.Response>;

function clientMessage(updateId: number, from: Client, content: Record<string, unknown>, chatType = 'private') {
  return {
    update_id: updateId,
    message: {
      message_id: updateId,
      date: 1_796_000_000,
      chat: { id: chatType === 'private' ? from.id : -100, type: chatType },
      from,
      ...content,
    },
  };
}

describe('client dialogs', () => {
  const telegram = new FakeTelegram();
  let app: INestApplication;
  let server: Server;
  let bots: Repository<TelegramBotOrm>;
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
    sessions = e2eSessions(app, 'dialogs');
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  beforeEach(async () => {
    telegram.reset();
    telegram.allow(TOKEN, { id: '9001', name: 'Север', username: 'sever_bot' });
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

  async function connectBot(cookie: string, businessId: string): Promise<Deliver> {
    const connected = await sessions.withSession(cookie).post('/bot').send({ token: TOKEN, greeting: 'Здравствуйте' });
    expect(connected.status).toBe(200);
    const row = await bots.findOneByOrFail({ businessId });
    const secret = telegram.webhooks.get(TOKEN)?.secretToken ?? '';
    return async (update) => {
      const res = await request(server)
        .post(`/telegram/webhook/${row.id}`)
        .set('X-Telegram-Bot-Api-Secret-Token', secret)
        .send(update);
      expect(res.status).toBe(200);
      return res;
    };
  }

  async function firstDialogId(cookie: string): Promise<string> {
    const list = await sessions.withSession(cookie).get('/dialogs');
    const id = (list.body as { dialogs: { id: string }[] }).dialogs[0]?.id;
    if (!id) throw new Error('no dialogs');
    return id;
  }

  it('requires a session for every dialog endpoint', async () => {
    const id = randomUUID();
    expect((await request(server).get('/dialogs')).status).toBe(401);
    expect((await request(server).get(`/dialogs/${id}`)).status).toBe(401);
    expect((await request(server).get('/dialogs/events')).status).toBe(401);
    expect((await request(server).post(`/dialogs/${id}/read`)).status).toBe(401);
    expect((await request(server).post(`/dialogs/${id}/messages`).send({ text: 'Привет' })).status).toBe(401);
  });

  it('lists dialogs by the latest message with unread counters and media kinds', async () => {
    const { cookie, businessId } = await sessions.openSession();
    const empty = await sessions.withSession(cookie).get('/dialogs');
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual({ dialogs: [] });

    const deliver = await connectBot(cookie, businessId);
    await deliver(clientMessage(1, ANNA, { text: '/start' }));
    await deliver(clientMessage(2, BORIS, { photo: [{ file_id: 'p1' }], caption: 'Такой торт' }));
    await deliver(clientMessage(3, ANNA, { voice: { file_id: 'v1' } }));
    await deliver(clientMessage(3, ANNA, { voice: { file_id: 'v1' } }));
    await deliver(clientMessage(4, ANNA, { text: 'в группе' }, 'group'));
    await deliver({
      update_id: 5,
      edited_message: { message_id: 1, text: 'правка', chat: { id: 77, type: 'private' }, from: ANNA },
    });

    const list = await sessions.withSession(cookie).get('/dialogs');
    expect(list.status).toBe(200);
    const dialogs = list.body.dialogs as Record<string, unknown>[];
    expect(dialogs.map((dialog) => [dialog.clientName, dialog.clientUsername, dialog.unreadCount])).toEqual([
      ['Анна', 'anna', 2],
      ['Борис', 'boris', 1],
    ]);
    expect(dialogs[0]?.lastMessage).toMatchObject({ direction: 'in', media: 'voice', text: '', status: 'received' });
    expect(dialogs[1]?.lastMessage).toMatchObject({ media: 'photo', text: 'Такой торт' });
    expect(typeof dialogs[0]?.lastMessageAt).toBe('string');
  });

  it('opens a dialog, marks it read and delivers replies in order', async () => {
    const { cookie, businessId } = await sessions.openSession();
    const deliver = await connectBot(cookie, businessId);
    await deliver(clientMessage(1, ANNA, { text: '/start' }));
    await deliver(clientMessage(2, ANNA, { text: 'Хочу торт' }));
    const id = await firstDialogId(cookie);
    const owner = sessions.withSession(cookie);

    const opened = await owner.get(`/dialogs/${id}`);
    expect(opened.status).toBe(200);
    expect(opened.body.dialog).toMatchObject({ id, clientName: 'Анна', clientUsername: 'anna', unreadCount: 2 });
    expect(opened.body.invoices).toEqual([]);
    expect((opened.body.messages as Record<string, unknown>[]).map((m) => [m.direction, m.text, m.status])).toEqual([
      ['in', '/start', 'received'],
      ['out', 'Здравствуйте', 'delivered'],
      ['in', 'Хочу торт', 'received'],
    ]);

    const read = await owner.post(`/dialogs/${id}/read`);
    expect(read.status).toBe(200);
    expect(read.body).toMatchObject({ id, unreadCount: 0 });

    const reply = await owner.post(`/dialogs/${id}/messages`).send({ text: 'Какой вес торта?' });
    expect(reply.status).toBe(200);
    expect(reply.body.messages).toEqual([
      expect.objectContaining({ direction: 'out', text: 'Какой вес торта?', status: 'delivered', failure: null }),
    ]);
    expect(reply.body.dialog.lastMessage).toMatchObject({ text: 'Какой вес торта?' });

    const long = await owner.post(`/dialogs/${id}/messages`).send({ text: `${'а'.repeat(TELEGRAM_TEXT_LIMIT)}б` });
    expect(long.status).toBe(200);
    expect((long.body.messages as { text: string }[]).map((m) => m.text.length)).toEqual([TELEGRAM_TEXT_LIMIT, 1]);
    expect(telegram.sent.map((sent) => sent.chatId)).toEqual(['77', '77', '77', '77']);

    const after = await owner.get(`/dialogs/${id}`);
    expect((after.body.messages as { text: string; status: string }[]).slice(-3).map((m) => [m.text.length, m.status]))
      .toEqual([[16, 'delivered'], [TELEGRAM_TEXT_LIMIT, 'delivered'], [1, 'delivered']]);
    expect(after.body.dialog.unreadCount).toBe(0);
  });

  it('shows a blocked client, rejects empty replies and keeps history without a bot', async () => {
    const { cookie, businessId } = await sessions.openSession();
    const deliver = await connectBot(cookie, businessId);
    await deliver(clientMessage(1, ANNA, { text: 'Хочу торт' }));
    const id = await firstDialogId(cookie);
    const owner = sessions.withSession(cookie);

    telegram.blockedChats.add('77');
    const blocked = await owner.post(`/dialogs/${id}/messages`).send({ text: 'Привет' });
    expect(blocked.status).toBe(200);
    expect(blocked.body.messages).toEqual([expect.objectContaining({ status: 'failed', failure: 'blocked' })]);

    const empty = await owner.post(`/dialogs/${id}/messages`).send({ text: '   ' });
    expect(empty.status).toBe(422);
    expect(empty.body.code).toBe('message_empty');

    expect((await owner.delete('/bot')).status).toBe(200);
    const offline = await owner.post(`/dialogs/${id}/messages`).send({ text: 'Привет' });
    expect(offline.status).toBe(409);
    expect(offline.body.code).toBe('bot_not_connected');
    const history = await owner.get(`/dialogs/${id}`);
    expect(history.status).toBe(200);
    expect(history.body.messages).toHaveLength(2);
  });

  it('keeps dialogs of another business invisible', async () => {
    const first = await sessions.openSession();
    const second = await sessions.openSession();
    const deliver = await connectBot(first.cookie, first.businessId);
    await deliver(clientMessage(1, ANNA, { text: 'Хочу торт' }));
    const id = await firstDialogId(first.cookie);
    const stranger = sessions.withSession(second.cookie);

    expect((await stranger.get('/dialogs')).body).toEqual({ dialogs: [] });
    const foreign = await stranger.get(`/dialogs/${id}`);
    expect(foreign.status).toBe(404);
    expect(foreign.body.code).toBe('dialog_not_found');
    expect((await stranger.post(`/dialogs/${id}/read`)).status).toBe(404);
    expect((await stranger.post(`/dialogs/${id}/messages`).send({ text: 'Привет' })).status).toBe(404);
    expect((await sessions.withSession(first.cookie).get('/dialogs/not-a-uuid')).status).toBe(404);
    expect(telegram.sent).toHaveLength(0);
  });

  it('pushes a new client message to the open service page over SSE', async () => {
    const { cookie, businessId } = await sessions.openSession();
    const deliver = await connectBot(cookie, businessId);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;

    const stream = await new Promise<IncomingMessage>((resolve, reject) => {
      httpGet({ host: '127.0.0.1', port, path: '/dialogs/events', headers: { Cookie: `session=${cookie}` } }, resolve)
        .on('error', reject);
    });
    try {
      expect(stream.statusCode).toBe(200);
      expect(stream.headers['content-type']).toContain('text/event-stream');
      const event = new Promise<string>((resolve) => {
        let body = '';
        stream.on('data', (chunk: Buffer) => {
          body += chunk.toString('utf8');
          if (/data: .*\n\n/.test(body)) resolve(body);
        });
      });

      await deliver(clientMessage(1, ANNA, { text: 'Хочу торт' }));
      const id = await firstDialogId(cookie);
      const raw = await event;
      expect(raw).toContain(`event: ${DIALOG_CHANGED_EVENT}`);
      expect(raw).toContain(JSON.stringify({ dialogId: id }));
    } finally {
      stream.destroy();
    }
  });
});

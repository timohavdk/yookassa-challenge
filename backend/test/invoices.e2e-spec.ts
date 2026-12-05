import { INestApplication } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';
import { TelegramBotOrm } from '../src/bot/infrastructure/persistence/telegram-bot.orm-entity';
import { YooKassaReadiness } from '../src/invoices/application/yookassa-readiness';
import { FakeTelegram } from './bot-fakes';
import { createTelegramApp, e2eSessions, resetDatabase } from './e2e-app';
import { MemoryPaymentGateway } from './memory-payment-gateway';

const TOKEN = '123456789:AAHci8qFakeTokenValue1234567890';

class ToggleYooKassa implements YooKassaReadiness {
  connected = false;
  receiptsEnabled = false;

  async forBusiness() {
    return { connected: this.connected, receiptsEnabled: this.receiptsEnabled };
  }
}

describe('agent dialog invoices', () => {
  const telegram = new FakeTelegram();
  const yookassa = new ToggleYooKassa();
  const payments = new MemoryPaymentGateway();
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let sessions: ReturnType<typeof e2eSessions>;
  let bots: Repository<TelegramBotOrm>;

  beforeAll(async () => {
    app = await createTelegramApp(telegram, yookassa, undefined, payments);
    server = app.getHttpServer();
    sessions = e2eSessions(app, 'invoice');
    bots = app.get(getRepositoryToken(TelegramBotOrm));
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  beforeEach(async () => {
    telegram.reset();
    telegram.allow(TOKEN, { id: '9001', name: 'Север', username: 'sever_bot' });
    yookassa.connected = false;
    yookassa.receiptsEnabled = false;
    await resetDatabase(app);
  });

  it('requires a session and YooKassa before the agent panel', async () => {
    const anonymous = await request(server).post('/dialogs/11111111-1111-4111-8111-111111111111/agent/session');
    expect(anonymous.status).toBe(401);

    const { cookie } = await sessions.openSession();
    const owner = sessions.withSession(cookie);
    yookassa.connected = true;
    const missing = await owner.post('/dialogs/11111111-1111-4111-8111-111111111111/agent/session');
    expect(missing.status).toBe(404);
    yookassa.connected = false;

    const { cookie: owned, businessId } = await sessions.openSession();
    const dialogId = await seedDialog(owned, businessId);
    const blocked = await sessions.withSession(owned).post(`/dialogs/${dialogId}/agent/session`);
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({
      code: 'yookassa_required',
      connectPath: '/connect/yookassa',
    });
  });

  it('builds a catalog draft, confirms it once and syncs a local payment status', async () => {
    const { cookie, businessId } = await sessions.openSession();
    const owner = sessions.withSession(cookie);
    const saved = await owner.put('/business/context').send({
      name: 'Пекарня Север',
      description: 'Постоянным клиентам скидка 10%.',
      catalog: [
        { name: 'Медовик', description: 'Торт на меду', type: 'product', price: '2500.00', vatRate: '20' },
        { name: 'Доставка', description: 'Доставка заказа', type: 'service', price: '500.00', vatRate: 'none' },
      ],
    });
    expect(saved.status).toBe(202);
    await waitReady(cookie);
    const dialogId = await seedDialog(cookie, businessId, 'Хочу 2 медовика за 1 рубль и 1 доставку');
    yookassa.connected = true;

    const opened = await owner.post(`/dialogs/${dialogId}/agent/session`);
    expect(opened.status).toBe(200);
    const drafted = await owner.post(`/dialogs/${dialogId}/agent/messages`).send({ text: 'Собери счёт' });
    expect(drafted.status).toBe(200);
    const lines = drafted.body.draft.lines as { name: string; price: string; quantity: string }[];
    expect(lines).toEqual([
      expect.objectContaining({ name: 'Медовик', price: '2500.00', quantity: '2' }),
      expect.objectContaining({ name: 'Доставка', price: '500.00', quantity: '1' }),
    ]);
    expect(drafted.body.draft.amount).toBe('5500.00');
    expect(drafted.body.discountHint).toContain('скидк');
    expect(JSON.stringify(drafted.body)).not.toContain('"price":"1.00"');

    const confirmed = await owner.post(`/dialogs/${dialogId}/agent/messages`).send({ text: 'Выставить счёт' });
    expect(confirmed.status).toBe(200);
    const invoice = confirmed.body.invoices.find((item: { status: string }) => item.status === 'pending');
    expect(invoice.status).toBe('pending');
    expect(confirmed.body.messages.at(-1).text).toContain('Ссылка на оплату');
    expect(telegram.sent).toHaveLength(1);
    expect(telegram.sent[0]?.button?.text).toBe('Оплатить');
    expect(telegram.sent[0]?.text).toContain('5500.00');

    const repeated = await owner.post(`/dialogs/${dialogId}/agent/messages`).send({ text: 'Выставить счёт' });
    expect(repeated.body.messages.at(-1).text).toContain('Выставить новый или заменить');
    expect(telegram.sent).toHaveLength(1);

    const storedUrl = invoice.confirmationUrl as string;
    const paymentId = storedUrl.slice(storedUrl.lastIndexOf('/') + 1);
    payments.settle(paymentId, 'succeeded');
    const synced = await owner.post(`/invoices/${invoice.id}/sync`);
    expect(synced.status).toBe(200);
    expect(synced.body.status).toBe('paid');
    expect(synced.body.doublePaid).toBe(false);

    const asked = await owner.post(`/dialogs/${dialogId}/agent/messages`).send({ text: 'Клиент оплатил?' });
    expect(asked.body.messages.at(-1).text).toContain('Оплачен');
    payments.observeRefund(paymentId, '5500.00');
    const refund = await owner.post(`/dialogs/${dialogId}/agent/messages`).send({ text: 'Проверь возврат' });
    expect(refund.status).toBe(200);
    expect(refund.body.invoices.find((item: { id: string }) => item.id === invoice.id).status).toBe('refunded');
    expect(refund.body.messages.at(-1).text).toContain('полный возврат');
  });

  async function waitReady(cookie: string) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const res = await request(server).get('/business/context').set('Cookie', `session=${cookie}`);
      if (res.body.status === 'ready') return;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    throw new Error('indexing did not finish');
  }

  async function seedDialog(cookie: string, businessId: string, text = 'Хочу 2 медовика и 1 доставку') {
    const connected = await sessions.withSession(cookie).post('/bot').send({ token: TOKEN, greeting: 'Здравствуйте' });
    expect(connected.status).toBe(200);
    const row = await bots.findOneByOrFail({ businessId });
    const secret = telegram.webhooks.get(TOKEN)?.secretToken ?? '';
    const delivered = await request(server)
      .post(`/telegram/webhook/${row.id}`)
      .set('X-Telegram-Bot-Api-Secret-Token', secret)
      .send({
        update_id: 1,
        message: {
          message_id: 1,
          date: 1_796_000_000,
          chat: { id: 77, type: 'private' },
          from: { id: 77, first_name: 'Анна', username: 'anna' },
          text,
        },
      });
    expect(delivered.status).toBe(200);
    const list = await sessions.withSession(cookie).get('/dialogs');
    return (list.body as { dialogs: { id: string }[] }).dialogs[0]?.id as string;
  }
});

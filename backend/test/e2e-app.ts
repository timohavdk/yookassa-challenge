import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { TELEGRAM_CLIENT, TelegramClient } from '../src/bot/application/telegram-client';
import { configureApp } from '../src/configure-app';
import { PAYMENT_GATEWAY, PaymentGateway } from '../src/invoices/application/payment-gateway';
import { YOOKASSA_READINESS, YooKassaReadiness } from '../src/invoices/application/yookassa-readiness';
import { YOOKASSA_MCP, YooKassaMcp } from '../src/yookassa/application/yookassa-mcp';

export const PASSWORD = 'secret12';

export async function createTelegramApp(
  telegram: TelegramClient,
  yookassa?: YooKassaReadiness,
  mcp?: YooKassaMcp,
  payments?: PaymentGateway,
): Promise<INestApplication> {
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(TELEGRAM_CLIENT)
    .useValue(telegram);
  if (yookassa) builder.overrideProvider(YOOKASSA_READINESS).useValue(yookassa);
  if (mcp) builder.overrideProvider(YOOKASSA_MCP).useValue(mcp);
  if (payments) builder.overrideProvider(PAYMENT_GATEWAY).useValue(payments);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

export async function resetDatabase(app: INestApplication): Promise<void> {
  await app.get(DataSource).query(`
    TRUNCATE TABLE
      agent_messages,
      agent_sessions,
      refund_lines,
      refunds,
      invoice_lines,
      invoices,
      dialog_messages,
      telegram_updates,
      dialogs,
      telegram_bots,
      yookassa_connections,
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
}

function tokenFrom(text: string) {
  const path = '/auth/verify?token=';
  const start = text.indexOf(path);
  if (start < 0) throw new Error(`token missing in ${text}`);
  return text.slice(start + path.length).split(/\s/)[0] ?? '';
}

function sessionCookie(res: request.Response): string {
  const raw = res.headers['set-cookie'];
  const header = Array.isArray(raw) ? raw.join('\n') : raw ?? '';
  return /session=([^;\s]+)/.exec(header)?.[1] ?? '';
}

/** Регистрирует и подтверждает аккаунт через dev-почту, отдаёт cookie сессии и id бизнеса. */
export function e2eSessions(app: INestApplication, prefix: string) {
  const server = app.getHttpServer();
  let seq = 0;

  async function openSession(): Promise<{ cookie: string; businessId: string }> {
    seq += 1;
    const email = `${prefix}${seq}@example.com`;
    await request(server).post('/auth/register').send({
      email,
      password: PASSWORD,
      passwordConfirmation: PASSWORD,
    });
    const mail = await request(server).get('/dev/mailbox').query({ email });
    expect(mail.status).toBe(200);
    const verified = await request(server)
      .post('/auth/verify-email')
      .send({ token: tokenFrom((mail.body as { text: string }).text) });
    expect(verified.status).toBe(200);
    const rows = await app.get(DataSource).query(
      'SELECT b.id FROM businesses b JOIN users u ON u.id::text = b."userId" WHERE u.email = $1',
      [email],
    );
    return { cookie: sessionCookie(verified), businessId: rows[0].id as string };
  }

  function withSession(cookie: string) {
    const header = `session=${cookie}`;
    return {
      get: (path: string) => request(server).get(path).set('Cookie', header),
      post: (path: string) => request(server).post(path).set('Cookie', header),
      put: (path: string) => request(server).put(path).set('Cookie', header),
      patch: (path: string) => request(server).patch(path).set('Cookie', header),
      delete: (path: string) => request(server).delete(path).set('Cookie', header),
    };
  }

  return { openSession, withSession };
}

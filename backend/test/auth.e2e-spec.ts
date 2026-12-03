import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource, Repository } from 'typeorm';
import { AppModule } from '../src/app.module';
import { MAILER } from '../src/auth/application/ports';
import { BusinessOrm as Business } from '../src/auth/infrastructure/persistence/business.orm-entity';
import { EmailTokenOrm as EmailToken } from '../src/auth/infrastructure/persistence/email-token.orm-entity';
import { SessionOrm as Session } from '../src/auth/infrastructure/persistence/session.orm-entity';
import { UserOrm as User } from '../src/auth/infrastructure/persistence/user.orm-entity';
import { configureApp } from '../src/configure-app';
import { sha256 } from '../src/common/crypto.util';
import { MailDeliveryFailed } from '../src/mail/mail-delivery-failed';

const PASSWORD = 'secret12';

describe('access', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let users: Repository<User>;
  let businesses: Repository<Business>;
  let sessions: Repository<Session>;
  let tokens: Repository<EmailToken>;
  let failApp: INestApplication;
  let failServer: ReturnType<INestApplication['getHttpServer']>;
  let seq = 0;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    users = app.get(getRepositoryToken(User));
    businesses = app.get(getRepositoryToken(Business));
    sessions = app.get(getRepositoryToken(Session));
    tokens = app.get(getRepositoryToken(EmailToken));

    const failRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MAILER)
      .useValue({
        send: async () => {
          throw new MailDeliveryFailed();
        },
      })
      .compile();
    failApp = failRef.createNestApplication({ logger: false });
    configureApp(failApp);
    await failApp.init();
    failServer = failApp.getHttpServer();
  });

  afterAll(async () => {
    if (failApp) await failApp.close();
    if (app) await app.close();
  });

  beforeEach(async () => {
    await app.get(DataSource).query(
      'TRUNCATE TABLE dialog_messages, telegram_updates, dialogs, telegram_bots, email_tokens, sessions, businesses, users RESTART IDENTITY CASCADE',
    );
  });

  function nextEmail(prefix = 'user') {
    seq += 1;
    return `${prefix}${seq}@example.com`;
  }

  function register(
    email: string,
    password = PASSWORD,
    passwordConfirmation = password,
  ) {
    return request(server)
      .post('/auth/register')
      .send({ email, password, passwordConfirmation });
  }

  function login(email: string, password: string) {
    return request(server).post('/auth/login').send({ email, password });
  }

  function cookieHeader(res: request.Response): string {
    const raw = res.headers['set-cookie'];
    if (!raw) return '';
    return Array.isArray(raw) ? raw.join('\n') : raw;
  }

  function sessionCookie(res: request.Response): string {
    const match = /session=([^;\s]+)/.exec(cookieHeader(res));
    return match?.[1] ?? '';
  }

  async function mailbox(email: string) {
    const res = await request(server).get('/dev/mailbox').query({ email });
    expect(res.status).toBe(200);
    return res.body as { to: string; subject: string; text: string };
  }

  function tokenFrom(text: string, kind: 'verify' | 'reset') {
    const path = kind === 'verify' ? '/auth/verify?token=' : '/auth/reset?token=';
    const start = text.indexOf(path);
    if (start < 0) throw new Error(`token missing in ${text}`);
    const value = text.slice(start + path.length).split(/\s/)[0];
    return value;
  }

  async function me(cookie: string) {
    return request(server).get('/auth/me').set('Cookie', `session=${cookie}`);
  }

  it('rejects a bad email, a weak password and a mismatch', async () => {
    const before = await users.count();
    const badEmail = await register('not-an-email');
    expect(badEmail.status).toBe(422);
    expect(badEmail.body).toEqual({
      code: 'email_invalid',
      message: 'Некорректный email',
    });

    const weak = await register(nextEmail('weak'), 'abcdefgh', 'abcdefgh');
    expect(weak.status).toBe(422);
    expect(weak.body).toEqual({
      code: 'password_invalid',
      message:
        'Пароль должен содержать минимум 8 символов, хотя бы одну букву и одну цифру',
    });

    const short = await register(nextEmail('short'), 'abc12', 'abc12');
    expect(short.status).toBe(422);
    expect(short.body.code).toBe('password_invalid');

    const digits = await register(nextEmail('digits'), '12345678', '12345678');
    expect(digits.status).toBe(422);
    expect(digits.body.code).toBe('password_invalid');

    const mismatch = await register(nextEmail('mismatch'), PASSWORD, 'secret123');
    expect(mismatch.status).toBe(422);
    expect(mismatch.body).toEqual({
      code: 'password_invalid',
      message: 'Пароли не совпадают',
    });
    expect(await users.count()).toBe(before);
  });

  it('registers a user and a business without a session', async () => {
    const email = `Mixed${seq + 1}@Example.com`;
    const res = await register(`  ${email}  `, 'пароль123', 'пароль123');
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ email: email.toLowerCase() });
    expect(res.headers['set-cookie']).toBeUndefined();

    const user = await users.findOneByOrFail({ email: email.toLowerCase() });
    expect(user.emailVerified).toBe(false);
    expect(user.onboardingCompleted).toBe(false);
    expect(await businesses.count({ where: { userId: user.id } })).toBe(1);
    expect(user.passwordHash).not.toBe('пароль123');

    const mail = await mailbox(email.toLowerCase());
    expect(mail.subject).toBe('Подтверждение email');
    expect(mail.text).toContain(
      `http://localhost:3000/auth/verify?token=${tokenFrom(mail.text, 'verify')}`,
    );

    const duplicate = await register(email.toLowerCase(), 'пароль123', 'пароль123');
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toEqual({
      code: 'email_taken',
      message: 'Email уже зарегистрирован',
    });

    const weakDuplicate = await register(email, 'nope', 'nope');
    expect(weakDuplicate.status).toBe(422);
    expect(weakDuplicate.body.code).toBe('password_invalid');
  });

  it('verifies email, sets a hashed session cookie and rejects the used link', async () => {
    const email = nextEmail('verify');
    expect((await register(email)).status).toBe(201);
    const token = tokenFrom((await mailbox(email)).text, 'verify');
    const res = await request(server).post('/auth/verify-email').send({ token });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email, onboardingCompleted: false });

    const header = cookieHeader(res).toLowerCase();
    expect(header).toContain('httponly');
    expect(header).toContain('samesite=lax');
    expect(header).toContain('path=/');
    expect(header).toContain('max-age=604800');
    expect(header).not.toContain('secure');

    const raw = sessionCookie(res);
    const session = await sessions.findOneByOrFail({ tokenHash: sha256(raw) });
    expect(session.tokenHash).not.toBe(raw);
    expect((await me(raw)).body).toEqual({ email, onboardingCompleted: false });

    const again = await request(server).post('/auth/verify-email').send({ token });
    expect(again.status).toBe(410);
    expect(again.body).toEqual({
      code: 'token_invalid',
      message: 'Ссылка недействительна',
    });
    expect(again.headers['set-cookie']).toBeUndefined();
  });

  it('returns 410 for an expired confirmation link', async () => {
    const email = nextEmail('expired');
    await register(email);
    const token = tokenFrom((await mailbox(email)).text, 'verify');
    await tokens.update(
      { tokenHash: sha256(token) },
      { expiresAt: new Date(Date.now() - 60_000) },
    );
    const res = await request(server).post('/auth/verify-email').send({ token });
    expect(res.status).toBe(410);
    expect(res.body.code).toBe('token_invalid');
    expect((await users.findOneByOrFail({ email })).emailVerified).toBe(false);
  });

  it('logs in with the same 401 for an unknown email and a wrong password', async () => {
    const email = nextEmail('login');
    await register(email);
    const token = tokenFrom((await mailbox(email)).text, 'verify');
    await request(server).post('/auth/verify-email').send({ token });

    const unverified = nextEmail('unverified');
    await register(unverified);
    const beforeVerify = await login(unverified, PASSWORD);
    expect(beforeVerify.status).toBe(403);
    expect(beforeVerify.body).toEqual({
      code: 'email_not_verified',
      message: 'Подтвердите email',
    });
    expect(beforeVerify.headers['set-cookie']).toBeUndefined();

    const unknown = await login(`missing-${email}`, PASSWORD);
    const wrong = await login(email, 'wrongpass1');
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual({
      code: 'invalid_credentials',
      message: 'Неверный email или пароль',
    });
    expect(wrong.body).toEqual(unknown.body);
    expect(unknown.headers['set-cookie']).toBeUndefined();

    const ok = await login(email, PASSWORD);
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ email, onboardingCompleted: false });
    expect(sessionCookie(ok)).not.toBe('');
  });

  it('resets the failure counter after a correct password, including an unverified account', async () => {
    const unverified = nextEmail('counter');
    await register(unverified);
    for (let i = 0; i < 4; i += 1) {
      expect((await login(unverified, 'wrongpass1')).status).toBe(401);
    }
    expect((await login(unverified, PASSWORD)).status).toBe(403);
    expect((await login(unverified, 'wrongpass1')).status).toBe(401);

    const email = nextEmail('resetcounter');
    await register(email);
    const token = tokenFrom((await mailbox(email)).text, 'verify');
    await request(server).post('/auth/verify-email').send({ token });
    for (let i = 0; i < 4; i += 1) {
      expect((await login(email, 'wrongpass1')).status).toBe(401);
    }
    expect((await login(email, PASSWORD)).status).toBe(200);
    for (let i = 0; i < 4; i += 1) {
      expect((await login(email, 'wrongpass1')).status).toBe(401);
    }
    expect((await login(email, 'wrongpass1')).status).toBe(429);
  });

  it('locks login for 15 minutes on the fifth failure and does not create unknown users', async () => {
    const email = nextEmail('lock');
    await register(email);
    const token = tokenFrom((await mailbox(email)).text, 'verify');
    await request(server).post('/auth/verify-email').send({ token });

    for (let i = 0; i < 4; i += 1) {
      const res = await login(email, 'wrongpass1');
      expect(res.status).toBe(401);
    }
    const blocked = await login(email, 'wrongpass1');
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('rate_limited');
    expect(blocked.body.message).toBe('Слишком много попыток. Попробуйте позже');
    expect(blocked.body.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.body.retryAfterSeconds).toBeLessThanOrEqual(15 * 60);

    const duringLock = await login(email, PASSWORD);
    expect(duringLock.status).toBe(429);
    expect(duringLock.headers['set-cookie']).toBeUndefined();

    await users.update({ email }, { lockedUntil: new Date(Date.now() - 1000) });
    const ok = await login(email, PASSWORD);
    expect(ok.status).toBe(200);
    const user = await users.findOneByOrFail({ email });
    expect(user.failedLoginAttempts).toBe(0);
    expect(user.lockedUntil == null).toBe(true);

    const ghost = nextEmail('ghost');
    const before = await users.count();
    for (let i = 0; i < 4; i += 1) {
      expect((await login(ghost, 'wrongpass1')).status).toBe(401);
    }
    const ghostBlocked = await login(ghost, 'wrongpass1');
    expect(ghostBlocked.status).toBe(429);
    expect(ghostBlocked.body.code).toBe('rate_limited');
    expect(await users.findOneBy({ email: ghost })).toBeNull();
    expect(await users.count()).toBe(before);
    expect((await login(ghost, 'wrongpass1')).status).toBe(429);
  });

  it('resends verification within the rate limit and hides unknown emails', async () => {
    const email = nextEmail('resend');
    await register(email);
    const first = tokenFrom((await mailbox(email)).text, 'verify');

    const resend = await request(server)
      .post('/auth/verify-email/resend')
      .send({ email });
    expect(resend.status).toBe(200);
    expect(resend.body).toEqual({ ok: true });
    const second = tokenFrom((await mailbox(email)).text, 'verify');
    expect(second).not.toBe(first);

    const limited = await request(server)
      .post('/auth/verify-email/resend')
      .send({ email });
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('rate_limited');
    expect(limited.body.message).toBe('Слишком много запросов. Попробуйте позже');
    expect(limited.body.retryAfterSeconds).toBeGreaterThan(0);
    expect(limited.body.retryAfterSeconds).toBeLessThanOrEqual(60);

    expect(
      (await request(server).post('/auth/verify-email').send({ token: first })).status,
    ).toBe(410);
    const verified = await request(server)
      .post('/auth/verify-email')
      .send({ token: second });
    expect(verified.status).toBe(200);

    const text = (await mailbox(email)).text;
    const again = await request(server)
      .post('/auth/verify-email/resend')
      .send({ email });
    const againSoon = await request(server)
      .post('/auth/verify-email/resend')
      .send({ email });
    expect(again.status).toBe(200);
    expect(againSoon.status).toBe(200);
    expect((await mailbox(email)).text).toBe(text);

    const unknown = nextEmail('no-such');
    const firstUnknown = await request(server)
      .post('/auth/verify-email/resend')
      .send({ email: unknown });
    expect(firstUnknown.body).toEqual({ ok: true });
    const secondUnknown = await request(server)
      .post('/auth/verify-email/resend')
      .send({ email: unknown });
    expect(secondUnknown.status).toBe(429);
    expect(secondUnknown.body.code).toBe('rate_limited');
    expect(
      (await request(server).get('/dev/mailbox').query({ email: unknown })).status,
    ).toBe(404);
  });

  it('answers password reset the same way when the email is unknown', async () => {
    const email = nextEmail('reset');
    await register(email);
    const unknown = nextEmail('reset-missing');

    const known = await request(server).post('/auth/password-reset').send({ email });
    const missing = await request(server)
      .post('/auth/password-reset')
      .send({ email: unknown });
    expect(known.status).toBe(200);
    expect(missing.status).toBe(200);
    expect(known.body).toEqual({ ok: true });
    expect(missing.body).toEqual(known.body);

    const mail = await mailbox(email);
    expect(mail.subject).toBe('Сброс пароля');
    expect(mail.text).toContain(
      `http://localhost:3000/auth/reset?token=${tokenFrom(mail.text, 'reset')}`,
    );
    expect(
      (await request(server).get('/dev/mailbox').query({ email: unknown })).status,
    ).toBe(404);

    expect(
      (await request(server).post('/auth/password-reset').send({ email })).status,
    ).toBe(429);
    const missingAgain = await request(server)
      .post('/auth/password-reset')
      .send({ email: unknown });
    expect(missingAgain.status).toBe(429);
    expect(missingAgain.body.code).toBe('rate_limited');
    expect(missingAgain.body.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('confirms reset for an unverified user, rejects a weak password and an expired link', async () => {
    const email = nextEmail('confirm');
    await register(email);
    await request(server).post('/auth/password-reset').send({ email });
    const token = tokenFrom((await mailbox(email)).text, 'reset');

    const weak = await request(server).post('/auth/password-reset/confirm').send({
      token,
      password: 'short',
    });
    expect(weak.status).toBe(422);
    expect(weak.body).toEqual({
      code: 'password_invalid',
      message:
        'Пароль должен содержать минимум 8 символов, хотя бы одну букву и одну цифру',
    });
    expect((await users.findOneByOrFail({ email })).emailVerified).toBe(false);

    const ok = await request(server).post('/auth/password-reset/confirm').send({
      token,
      password: 'newpass99',
    });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ email, onboardingCompleted: false });
    expect(sessionCookie(ok)).not.toBe('');
    expect((await users.findOneByOrFail({ email })).emailVerified).toBe(true);
    expect((await login(email, PASSWORD)).status).toBe(401);
    expect((await login(email, 'newpass99')).status).toBe(200);

    const used = await request(server).post('/auth/password-reset/confirm').send({
      token,
      password: 'newpass99',
    });
    expect(used.status).toBe(410);
    expect(used.body).toEqual({
      code: 'token_invalid',
      message: 'Ссылка недействительна',
    });

    const expiredEmail = nextEmail('reset-expired');
    await register(expiredEmail);
    await request(server).post('/auth/password-reset').send({ email: expiredEmail });
    const expiredToken = tokenFrom((await mailbox(expiredEmail)).text, 'reset');
    await tokens.update(
      { tokenHash: sha256(expiredToken) },
      { expiresAt: new Date(Date.now() - 60_000) },
    );
    const expired = await request(server).post('/auth/password-reset/confirm').send({
      token: expiredToken,
      password: 'newpass99',
    });
    expect(expired.status).toBe(410);
    expect(expired.body.code).toBe('token_invalid');
    expect((await users.findOneByOrFail({ email: expiredEmail })).emailVerified).toBe(
      false,
    );
    expect((await login(expiredEmail, PASSWORD)).status).toBe(403);
  });

  it('drops every previous session when the password is reset', async () => {
    const email = nextEmail('sessions');
    await register(email);
    const verifyToken = tokenFrom((await mailbox(email)).text, 'verify');
    const verified = await request(server)
      .post('/auth/verify-email')
      .send({ token: verifyToken });
    const cookie1 = sessionCookie(verified);
    const loggedIn = await login(email, PASSWORD);
    const cookie2 = sessionCookie(loggedIn);
    expect(cookie1).not.toBe(cookie2);

    await request(server).post('/auth/password-reset').send({ email });
    const resetToken = tokenFrom((await mailbox(email)).text, 'reset');
    const confirm = await request(server).post('/auth/password-reset/confirm').send({
      token: resetToken,
      password: 'newpass99',
    });
    const cookie3 = sessionCookie(confirm);
    const user = await users.findOneByOrFail({ email });
    expect(await sessions.count({ where: { userId: user.id } })).toBe(1);
    expect((await me(cookie1)).status).toBe(401);
    expect((await me(cookie2)).status).toBe(401);
    expect((await me(cookie3)).body).toEqual({
      email,
      onboardingCompleted: false,
    });
  });

  it('logs out, reports the current user and requires a session for onboarding', async () => {
    const email = nextEmail('me');
    await register(email);
    const token = tokenFrom((await mailbox(email)).text, 'verify');
    const verified = await request(server).post('/auth/verify-email').send({ token });
    const cookie = sessionCookie(verified);

    expect((await me(cookie)).body).toEqual({
      email,
      onboardingCompleted: false,
    });
    const status = await request(server)
      .get('/onboarding/status')
      .set('Cookie', `session=${cookie}`);
    expect(status.status).toBe(200);
    expect(status.body).toEqual({
      completed: false,
      steps: [
        { id: 'context', done: false },
        { id: 'bot', done: false },
        { id: 'yookassa', done: false },
      ],
    });

    const anonymousStatus = await request(server).get('/onboarding/status');
    expect(anonymousStatus.status).toBe(401);
    expect(anonymousStatus.body).toEqual({
      code: 'unauthorized',
      message: 'Требуется авторизация',
    });
    expect((await request(server).get('/auth/me')).status).toBe(401);

    const out = await request(server)
      .post('/auth/logout')
      .set('Cookie', `session=${cookie}`);
    expect(out.status).toBe(200);
    expect(out.body).toEqual({ ok: true });
    expect(cookieHeader(out).toLowerCase()).toContain('session=');
    expect((await me(cookie)).status).toBe(401);
    expect((await sessions.findOneBy({ tokenHash: sha256(cookie) }))).toBeNull();

    const again = await request(server).post('/auth/logout');
    expect(again.status).toBe(200);
    expect(again.body).toEqual({ ok: true });
  });

  it('does not keep the account when the confirmation email fails', async () => {
    const email = nextEmail('mailfail');
    const body = {
      email,
      password: PASSWORD,
      passwordConfirmation: PASSWORD,
    };
    const failed = await request(failServer).post('/auth/register').send(body);
    expect(failed.status).toBe(502);
    expect(failed.body).toEqual({
      code: 'mail_failed',
      message: 'Не удалось отправить письмо',
    });
    expect(failed.headers['set-cookie']).toBeUndefined();
    expect(await users.findOneBy({ email })).toBeNull();
    expect(await businesses.count()).toBe(0);
    expect(await tokens.count()).toBe(0);
    expect(await sessions.count()).toBe(0);

    const retry = await request(failServer).post('/auth/register').send(body);
    expect(retry.status).toBe(502);
    expect(retry.body.code).toBe('mail_failed');
    expect(await users.findOneBy({ email })).toBeNull();
  });
});

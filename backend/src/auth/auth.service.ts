import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { DataSource, IsNull, Repository } from 'typeorm';
import { ApiException } from '../common/api.exception';
import { isUniqueViolation, randomToken, sha256 } from '../common/crypto.util';
import {
  asString,
  bcryptRounds,
  isValidEmail,
  normalizeEmail,
  passwordProblem,
} from '../common/password.util';
import { MailService } from '../mail/mail.service';
import { sessionTtlMs } from './cookie';
import { Business } from './entities/business.entity';
import { EmailToken, EmailTokenType } from './entities/email-token.entity';
import { Session } from './entities/session.entity';
import { User } from './entities/user.entity';

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const RATE_WINDOW_MS = 60 * 1000;
const MAX_LOGIN_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

const INVALID_CREDENTIALS = 'Неверный email или пароль';
const LOGIN_LIMIT = 'Слишком много попыток. Попробуйте позже';
const REQUEST_LIMIT = 'Слишком много запросов. Попробуйте позже';
const TOKEN_INVALID = 'Ссылка недействительна';

type AuthBody = {
  email?: unknown;
  password?: unknown;
  passwordConfirmation?: unknown;
  token?: unknown;
};

type SessionResult = {
  sessionToken: string;
  email: string;
  onboardingCompleted: boolean;
};

type LoginBucket = { failures: number; lockedUntil: number };

@Injectable()
export class AuthService {
  private readonly verifyResendMemory = new Map<string, number>();
  private readonly resetMemory = new Map<string, number>();
  private readonly loginMemory = new Map<string, LoginBucket>();

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
    @InjectRepository(EmailToken)
    private readonly emailTokens: Repository<EmailToken>,
    private readonly mail: MailService,
    private readonly dataSource: DataSource,
  ) {}

  async register(body: AuthBody | undefined): Promise<{ email: string }> {
    const email = normalizeEmail(body?.email);
    if (!isValidEmail(email)) {
      throw new ApiException(422, 'email_invalid', 'Некорректный email');
    }
    const problem = passwordProblem(
      asString(body?.password),
      asString(body?.passwordConfirmation),
    );
    if (problem) throw new ApiException(422, 'password_invalid', problem);

    const existing = await this.users.findOne({ where: { email } });
    if (existing) {
      throw new ApiException(409, 'email_taken', 'Email уже зарегистрирован');
    }

    const passwordHash = await bcrypt.hash(asString(body?.password), bcryptRounds());
    const raw = randomToken();
    try {
      await this.dataSource.transaction(async (manager) => {
        const user = await manager.save(
          User,
          manager.create(User, {
            email,
            passwordHash,
            emailVerified: false,
            onboardingCompleted: false,
            failedLoginAttempts: 0,
            lockedUntil: null,
            verifyEmailSentAt: null,
            passwordResetSentAt: null,
          }),
        );
        await manager.save(
          Business,
          manager.create(Business, { userId: user.id }),
        );
        await manager.save(
          EmailToken,
          manager.create(EmailToken, {
            userId: user.id,
            type: EmailTokenType.Verify,
            tokenHash: sha256(raw),
            expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
            usedAt: null,
          }),
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiException(409, 'email_taken', 'Email уже зарегистрирован');
      }
      throw error;
    }

    await this.sendVerifyMail(email, raw);
    return { email };
  }

  async resendVerification(body: AuthBody | undefined): Promise<{ ok: true }> {
    const email = normalizeEmail(body?.email);
    const user = isValidEmail(email)
      ? await this.users.findOne({ where: { email } })
      : null;

    if (!user || user.emailVerified) {
      if (!user) {
        const retry = this.consumeMemory(this.verifyResendMemory, email);
        if (retry !== null) this.tooMany(REQUEST_LIMIT, retry);
      }
      return { ok: true };
    }

    const retry = this.windowRemaining(user.verifyEmailSentAt);
    if (retry !== null) this.tooMany(REQUEST_LIMIT, retry);

    user.verifyEmailSentAt = new Date();
    await this.users.save(user);
    const token = await this.issueEmailToken(
      user.id,
      EmailTokenType.Verify,
      VERIFY_TTL_MS,
    );
    try {
      await this.sendVerifyMail(user.email, token);
    } catch (error) {
      user.verifyEmailSentAt = null;
      await this.users.save(user);
      throw error;
    }
    return { ok: true };
  }

  async verifyEmail(body: AuthBody | undefined): Promise<SessionResult> {
    const token = await this.findActiveToken(
      asString(body?.token),
      EmailTokenType.Verify,
    );
    if (!token) throw new ApiException(410, 'token_invalid', TOKEN_INVALID);

    const user = await this.users.findOne({ where: { id: token.userId } });
    if (!user) throw new ApiException(410, 'token_invalid', TOKEN_INVALID);

    await this.dataSource.transaction(async (manager) => {
      const fresh = await manager.findOne(EmailToken, { where: { id: token.id } });
      if (!fresh || fresh.usedAt || this.isExpired(fresh.expiresAt)) {
        throw new ApiException(410, 'token_invalid', TOKEN_INVALID);
      }
      fresh.usedAt = new Date();
      user.emailVerified = true;
      await manager.save(fresh);
      await manager.save(user);
    });

    return {
      sessionToken: await this.createSession(user.id),
      email: user.email,
      onboardingCompleted: user.onboardingCompleted,
    };
  }

  async login(body: AuthBody | undefined): Promise<SessionResult> {
    const email = normalizeEmail(body?.email);
    const password = asString(body?.password);
    const user = isValidEmail(email)
      ? await this.users.findOne({ where: { email } })
      : null;

    if (!user) {
      const blocked = this.unknownLockRemaining(email);
      if (blocked !== null) this.tooMany(LOGIN_LIMIT, blocked);
      this.registerUnknownFailure(email);
    }

    const blocked = this.lockRemaining(user.lockedUntil);
    if (blocked !== null) this.tooMany(LOGIN_LIMIT, blocked);
    if (user.lockedUntil && new Date(user.lockedUntil).getTime() <= Date.now()) {
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= MAX_LOGIN_FAILURES) {
        user.lockedUntil = new Date(Date.now() + LOCK_MS);
        await this.users.save(user);
        this.tooMany(LOGIN_LIMIT, Math.ceil(LOCK_MS / 1000));
      }
      await this.users.save(user);
      throw new ApiException(401, 'invalid_credentials', INVALID_CREDENTIALS);
    }

    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    await this.users.save(user);

    if (!user.emailVerified) {
      throw new ApiException(403, 'email_not_verified', 'Подтвердите email');
    }

    return {
      sessionToken: await this.createSession(user.id),
      email: user.email,
      onboardingCompleted: user.onboardingCompleted,
    };
  }

  async requestPasswordReset(body: AuthBody | undefined): Promise<{ ok: true }> {
    const email = normalizeEmail(body?.email);
    const user = isValidEmail(email)
      ? await this.users.findOne({ where: { email } })
      : null;

    if (!user) {
      const retry = this.consumeMemory(this.resetMemory, email);
      if (retry !== null) this.tooMany(REQUEST_LIMIT, retry);
      return { ok: true };
    }

    const retry = this.windowRemaining(user.passwordResetSentAt);
    if (retry !== null) this.tooMany(REQUEST_LIMIT, retry);

    user.passwordResetSentAt = new Date();
    await this.users.save(user);
    const token = await this.issueEmailToken(
      user.id,
      EmailTokenType.Reset,
      RESET_TTL_MS,
    );
    try {
      await this.mail.send(
        user.email,
        'Сброс пароля',
        [
          'Здравствуйте!',
          '',
          'Задайте новый пароль по ссылке:',
          `${this.appUrl()}/auth/reset?token=${token}`,
          '',
          'Ссылка действует 1 час. Если вы не запрашивали сброс, проигнорируйте это письмо.',
        ].join('\n'),
      );
    } catch (error) {
      user.passwordResetSentAt = null;
      await this.users.save(user);
      throw error;
    }
    return { ok: true };
  }

  async confirmPasswordReset(body: AuthBody | undefined): Promise<SessionResult> {
    const token = await this.findActiveToken(
      asString(body?.token),
      EmailTokenType.Reset,
    );
    if (!token) throw new ApiException(410, 'token_invalid', TOKEN_INVALID);

    const problem = passwordProblem(
      asString(body?.password),
      asString(body?.passwordConfirmation),
    );
    if (problem) throw new ApiException(422, 'password_invalid', problem);

    const user = await this.users.findOne({ where: { id: token.userId } });
    if (!user) throw new ApiException(410, 'token_invalid', TOKEN_INVALID);

    const passwordHash = await bcrypt.hash(asString(body?.password), bcryptRounds());
    const sessionToken = randomToken();

    await this.dataSource.transaction(async (manager) => {
      const fresh = await manager.findOne(EmailToken, { where: { id: token.id } });
      if (!fresh || fresh.usedAt || this.isExpired(fresh.expiresAt)) {
        throw new ApiException(410, 'token_invalid', TOKEN_INVALID);
      }
      fresh.usedAt = new Date();
      user.passwordHash = passwordHash;
      user.emailVerified = true;
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
      await manager.save(fresh);
      await manager.save(user);
      await manager.delete(Session, { userId: user.id });
      await manager.save(
        Session,
        manager.create(Session, {
          userId: user.id,
          tokenHash: sha256(sessionToken),
          expiresAt: new Date(Date.now() + sessionTtlMs()),
        }),
      );
    });

    return {
      sessionToken,
      email: user.email,
      onboardingCompleted: user.onboardingCompleted,
    };
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.sessions.delete({ tokenHash: sha256(rawToken) });
  }

  async authenticate(rawToken: string | undefined): Promise<User | null> {
    if (!rawToken) return null;
    const session = await this.sessions.findOne({
      where: { tokenHash: sha256(rawToken) },
    });
    if (!session) return null;
    if (this.isExpired(session.expiresAt)) {
      await this.sessions.delete({ id: session.id });
      return null;
    }
    return this.users.findOne({ where: { id: session.userId } });
  }

  private async createSession(userId: string): Promise<string> {
    const raw = randomToken();
    await this.sessions.save(
      this.sessions.create({
        userId,
        tokenHash: sha256(raw),
        expiresAt: new Date(Date.now() + sessionTtlMs()),
      }),
    );
    return raw;
  }

  private async issueEmailToken(
    userId: string,
    type: string,
    ttlMs: number,
  ): Promise<string> {
    const previous = await this.emailTokens.find({
      where: { userId, type, usedAt: IsNull() },
    });
    const now = new Date();
    for (const item of previous) item.usedAt = now;
    if (previous.length > 0) await this.emailTokens.save(previous);

    const raw = randomToken();
    await this.emailTokens.save(
      this.emailTokens.create({
        userId,
        type,
        tokenHash: sha256(raw),
        expiresAt: new Date(Date.now() + ttlMs),
        usedAt: null,
      }),
    );
    return raw;
  }

  private async findActiveToken(
    raw: string,
    type: string,
  ): Promise<EmailToken | null> {
    if (!raw) return null;
    const token = await this.emailTokens.findOne({
      where: { tokenHash: sha256(raw), type },
    });
    if (!token || token.usedAt || this.isExpired(token.expiresAt)) return null;
    return token;
  }

  private async sendVerifyMail(email: string, token: string) {
    await this.mail.send(
      email,
      'Подтверждение email',
      [
        'Здравствуйте!',
        '',
        'Подтвердите адрес, перейдя по ссылке:',
        `${this.appUrl()}/auth/verify?token=${token}`,
        '',
        'Ссылка действует 24 часа.',
      ].join('\n'),
    );
  }

  private appUrl(): string {
    return (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
  }

  private isExpired(value: Date): boolean {
    return new Date(value).getTime() <= Date.now();
  }

  private windowRemaining(sentAt: Date | null): number | null {
    if (!sentAt) return null;
    const elapsed = Date.now() - new Date(sentAt).getTime();
    if (elapsed >= RATE_WINDOW_MS) return null;
    return Math.max(1, Math.ceil((RATE_WINDOW_MS - elapsed) / 1000));
  }

  private consumeMemory(map: Map<string, number>, key: string): number | null {
    const last = map.get(key);
    const now = Date.now();
    if (last !== undefined && now - last < RATE_WINDOW_MS) {
      return Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - last)) / 1000));
    }
    map.set(key, now);
    return null;
  }

  private unknownLockRemaining(email: string): number | null {
    const bucket = this.loginMemory.get(email);
    if (!bucket) return null;
    const now = Date.now();
    if (bucket.lockedUntil > now) {
      return Math.max(1, Math.ceil((bucket.lockedUntil - now) / 1000));
    }
    if (bucket.lockedUntil > 0) {
      bucket.failures = 0;
      bucket.lockedUntil = 0;
    }
    return null;
  }

  private registerUnknownFailure(email: string): never {
    const bucket = this.loginMemory.get(email) ?? { failures: 0, lockedUntil: 0 };
    bucket.failures += 1;
    if (bucket.failures >= MAX_LOGIN_FAILURES) {
      bucket.lockedUntil = Date.now() + LOCK_MS;
      this.loginMemory.set(email, bucket);
      this.tooMany(LOGIN_LIMIT, Math.ceil(LOCK_MS / 1000));
    }
    this.loginMemory.set(email, bucket);
    throw new ApiException(401, 'invalid_credentials', INVALID_CREDENTIALS);
  }

  private lockRemaining(lockedUntil: Date | null): number | null {
    if (!lockedUntil) return null;
    const until = new Date(lockedUntil).getTime();
    if (until <= Date.now()) return null;
    return Math.max(1, Math.ceil((until - Date.now()) / 1000));
  }

  private tooMany(message: string, retryAfterSeconds: number): never {
    throw new ApiException(429, 'rate_limited', message, { retryAfterSeconds });
  }
}

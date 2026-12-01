import { Inject, Injectable } from '@nestjs/common';
import { AuthFailure, rateLimited } from '../domain/auth-failure';
import { isValidEmail, normalizeEmail } from '../domain/email-address';
import {
  EMAIL_NOT_VERIFIED,
  INVALID_CREDENTIALS,
  LOGIN_LIMIT,
} from '../domain/messages';
import { LoginThrottle } from './login-throttle';
import { SessionResult } from './messages';
import { openSession } from './open-session';
import {
  AUTH_REPOSITORIES,
  AUTH_RUNTIME,
  AuthRepositories,
  AuthRuntime,
  CLOCK,
  Clock,
  ID_GENERATOR,
  IdGenerator,
  PASSWORD_HASHER,
  PasswordHasher,
  TOKEN_GENERATOR,
  TokenGenerator,
} from './ports';

@Injectable()
export class LoginUser {
  constructor(
    @Inject(AUTH_REPOSITORIES) private readonly repos: AuthRepositories,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(TOKEN_GENERATOR) private readonly tokens: TokenGenerator,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(AUTH_RUNTIME) private readonly runtime: AuthRuntime,
    private readonly unknownAttempts: LoginThrottle,
  ) {}

  async execute(input: { email: string; password: string }): Promise<SessionResult> {
    const email = normalizeEmail(input.email ?? '');
    const password = input.password ?? '';
    const now = this.clock.now();
    const user = isValidEmail(email) ? await this.repos.users.findByEmail(email) : null;

    if (!user) {
      const blocked = this.unknownAttempts.remaining(email, now.getTime());
      if (blocked !== null) throw rateLimited(LOGIN_LIMIT, blocked);
      throw this.unknownAttempts.failure(email, now.getTime());
    }

    const blocked = user.lockRetrySeconds(now);
    if (blocked !== null) throw rateLimited(LOGIN_LIMIT, blocked);
    user.releaseExpiredLock(now);

    const matches = await this.hasher.verify(password, user.passwordHash);
    if (!matches) {
      const result = user.rejectPassword(now);
      await this.repos.users.save(user);
      if (result.outcome === 'locked') {
        throw rateLimited(LOGIN_LIMIT, result.retryAfterSeconds);
      }
      throw new AuthFailure('invalid_credentials', INVALID_CREDENTIALS);
    }

    user.acceptPassword();
    await this.repos.users.save(user);
    if (!user.isEmailVerified()) {
      throw new AuthFailure('email_not_verified', EMAIL_NOT_VERIFIED);
    }

    return {
      sessionToken: await openSession(
        this.repos.sessions,
        this.ids,
        this.tokens,
        user.id,
        new Date(now.getTime() + this.runtime.sessionTtlMs),
      ),
      email: user.email,
      onboardingCompleted: user.onboardingCompleted,
    };
  }
}

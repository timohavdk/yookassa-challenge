import { Inject, Injectable } from '@nestjs/common';
import { rateLimited } from '../domain/auth-failure';
import { isValidEmail, normalizeEmail } from '../domain/email-address';
import { EmailTokenType } from '../domain/email-token';
import { REQUEST_LIMIT } from '../domain/messages';
import { RESET_TTL_MS } from '../domain/policy';
import { MemoryRateGate, RESET_REQUEST_GATE } from './memory-rate-gate';
import { resetLetter } from './messages';
import {
  AUTH_REPOSITORIES,
  AUTH_RUNTIME,
  AuthRepositories,
  AuthRuntime,
  CLOCK,
  Clock,
  ID_GENERATOR,
  IdGenerator,
  MAILER,
  Mailer,
  TOKEN_GENERATOR,
  TokenGenerator,
} from './ports';
import { replaceEmailToken } from './replace-email-token';
import { sendAccountEmail } from './send-account-email';

@Injectable()
export class RequestPasswordReset {
  constructor(
    @Inject(AUTH_REPOSITORIES) private readonly repos: AuthRepositories,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(TOKEN_GENERATOR) private readonly tokens: TokenGenerator,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(AUTH_RUNTIME) private readonly runtime: AuthRuntime,
    @Inject(RESET_REQUEST_GATE) private readonly unknownResets: MemoryRateGate,
  ) {}

  async execute(input: { email: string }): Promise<{ ok: true }> {
    const email = normalizeEmail(input.email ?? '');
    const now = this.clock.now();
    const user = isValidEmail(email) ? await this.repos.users.findByEmail(email) : null;

    if (!user) {
      const retry = this.unknownResets.consume(email, now.getTime());
      if (retry !== null) throw rateLimited(REQUEST_LIMIT, retry);
      return { ok: true };
    }

    const retry = user.resetRetrySeconds(now);
    if (retry !== null) throw rateLimited(REQUEST_LIMIT, retry);

    await sendAccountEmail({
      user,
      now,
      markSent: (account, at) => account.markResetSent(at),
      clearSent: (account) => account.clearResetSent(),
      saveUser: (account) => this.repos.users.save(account),
      issueToken: () =>
        replaceEmailToken(
          this.repos.emailTokens,
          this.ids,
          this.tokens,
          user.id,
          EmailTokenType.Reset,
          RESET_TTL_MS,
          now,
        ),
      send: (rawToken) =>
        this.mailer.send({
          to: user.email,
          subject: 'Сброс пароля',
          text: resetLetter(this.runtime.frontendUrl, rawToken),
        }),
    });
    return { ok: true };
  }
}

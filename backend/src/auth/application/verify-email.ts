import { Inject, Injectable } from '@nestjs/common';
import { AuthFailure } from '../domain/auth-failure';
import { EmailTokenType } from '../domain/email-token';
import { TOKEN_INVALID } from '../domain/messages';
import { consumeEmailToken } from './consume-email-token';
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
  TOKEN_GENERATOR,
  TokenGenerator,
  UNIT_OF_WORK,
  UnitOfWork,
} from './ports';

@Injectable()
export class VerifyEmail {
  constructor(
    @Inject(AUTH_REPOSITORIES) private readonly repos: AuthRepositories,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(TOKEN_GENERATOR) private readonly tokens: TokenGenerator,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(AUTH_RUNTIME) private readonly runtime: AuthRuntime,
  ) {}

  async execute(input: { token: string }): Promise<SessionResult> {
    const now = this.clock.now();
    const rawToken = input.token ?? '';
    const token = await this.repos.emailTokens.findByHash(
      this.tokens.hash(rawToken),
      EmailTokenType.Verify,
    );
    if (!token || !token.isUsable(now)) {
      throw new AuthFailure('token_invalid', TOKEN_INVALID);
    }
    const user = await this.repos.users.findById(token.userId);
    if (!user) throw new AuthFailure('token_invalid', TOKEN_INVALID);

    await this.unitOfWork.transaction(async (repos) => {
      await consumeEmailToken(repos.emailTokens, token.id, now);
      user.markEmailVerified();
      await repos.users.save(user);
    });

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

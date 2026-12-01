import { Inject, Injectable } from '@nestjs/common';
import { AuthFailure } from '../domain/auth-failure';
import { EmailTokenType } from '../domain/email-token';
import { TOKEN_INVALID } from '../domain/messages';
import { passwordStrengthProblem } from '../domain/password';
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
  PASSWORD_HASHER,
  PasswordHasher,
  TOKEN_GENERATOR,
  TokenGenerator,
  UNIT_OF_WORK,
  UnitOfWork,
} from './ports';

@Injectable()
export class ConfirmPasswordReset {
  constructor(
    @Inject(AUTH_REPOSITORIES) private readonly repos: AuthRepositories,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(TOKEN_GENERATOR) private readonly tokens: TokenGenerator,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(AUTH_RUNTIME) private readonly runtime: AuthRuntime,
  ) {}

  async execute(input: { token: string; password: string }): Promise<SessionResult> {
    const now = this.clock.now();
    const rawToken = input.token ?? '';
    const token = await this.repos.emailTokens.findByHash(
      this.tokens.hash(rawToken),
      EmailTokenType.Reset,
    );
    if (!token || !token.isUsable(now)) {
      throw new AuthFailure('token_invalid', TOKEN_INVALID);
    }
    const problem = passwordStrengthProblem(input.password ?? '');
    if (problem) throw new AuthFailure('password_invalid', problem);
    const user = await this.repos.users.findById(token.userId);
    if (!user) throw new AuthFailure('token_invalid', TOKEN_INVALID);

    const passwordHash = await this.hasher.hash(input.password);
    const sessionToken = await this.unitOfWork.transaction(async (repos) => {
      await consumeEmailToken(repos.emailTokens, token.id, now);
      user.applyNewPassword(passwordHash);
      await repos.users.save(user);
      await repos.sessions.deleteAllForUser(user.id);
      return openSession(
        repos.sessions,
        this.ids,
        this.tokens,
        user.id,
        new Date(now.getTime() + this.runtime.sessionTtlMs),
      );
    });

    return {
      sessionToken,
      email: user.email,
      onboardingCompleted: user.onboardingCompleted,
    };
  }
}

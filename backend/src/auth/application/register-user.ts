import { Inject, Injectable } from '@nestjs/common';
import { AuthFailure } from '../domain/auth-failure';
import { BusinessAccount } from '../domain/business-account';
import { EmailToken, EmailTokenType } from '../domain/email-token';
import { normalizeEmail } from '../domain/email-address';
import { EMAIL_TAKEN } from '../domain/messages';
import { VERIFY_TTL_MS } from '../domain/policy';
import { UserAccount } from '../domain/user-account';
import { verificationLetter } from './messages';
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
  PASSWORD_HASHER,
  PasswordHasher,
  TOKEN_GENERATOR,
  TokenGenerator,
  UNIT_OF_WORK,
  UnitOfWork,
} from './ports';

@Injectable()
export class RegisterUser {
  constructor(
    @Inject(AUTH_REPOSITORIES) private readonly repos: AuthRepositories,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: UnitOfWork,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(TOKEN_GENERATOR) private readonly tokens: TokenGenerator,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(AUTH_RUNTIME) private readonly runtime: AuthRuntime,
  ) {}

  async execute(input: { email: string; password: string }): Promise<{ email: string }> {
    const email = normalizeEmail(input.email);
    const existing = await this.repos.users.findByEmail(email);
    if (existing) throw new AuthFailure('email_taken', EMAIL_TAKEN);

    const passwordHash = await this.hasher.hash(input.password);
    const now = this.clock.now();
    const rawToken = this.tokens.random();

    await this.unitOfWork.transaction(async (repos) => {
      const user = UserAccount.register({
        id: this.ids.next(),
        email,
        passwordHash,
      });
      await repos.users.insert(user);
      await repos.businesses.insert(BusinessAccount.open(this.ids.next(), user.id));
      await repos.emailTokens.insert(
        EmailToken.issue({
          id: this.ids.next(),
          userId: user.id,
          type: EmailTokenType.Verify,
          tokenHash: this.tokens.hash(rawToken),
          expiresAt: new Date(now.getTime() + VERIFY_TTL_MS),
        }),
      );
      await this.mailer.send({
        to: user.email,
        subject: 'Подтверждение email',
        text: verificationLetter(this.runtime.frontendUrl, rawToken),
      });
    });

    return { email };
  }
}

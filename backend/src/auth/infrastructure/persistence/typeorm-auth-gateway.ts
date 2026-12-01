import { EntityManager, IsNull, Repository } from 'typeorm';
import { AuthFailure } from '../../domain/auth-failure';
import { BusinessAccount } from '../../domain/business-account';
import { EmailToken, EmailTokenType } from '../../domain/email-token';
import { EMAIL_TAKEN } from '../../domain/messages';
import { UserAccount, UserSnapshot } from '../../domain/user-account';
import { UserSession } from '../../domain/user-session';
import { AuthRepositories } from '../../application/ports';
import { BusinessOrm } from './business.orm-entity';
import { EmailTokenOrm } from './email-token.orm-entity';
import { SessionOrm } from './session.orm-entity';
import { isUniqueViolation } from './unique-violation';
import { UserOrm } from './user.orm-entity';

function asTokenType(value: string): EmailTokenType {
  if (value === EmailTokenType.Verify || value === EmailTokenType.Reset) return value;
  throw new Error(`Unknown email token type: ${value}`);
}

export class TypeOrmAuthGateway implements AuthRepositories {
  readonly users: AuthRepositories['users'];
  readonly businesses: AuthRepositories['businesses'];
  readonly sessions: AuthRepositories['sessions'];
  readonly emailTokens: AuthRepositories['emailTokens'];

  constructor(private readonly manager: EntityManager) {
    this.users = {
      findByEmail: (email) => this.findUser({ email }),
      findById: (id) => this.findUser({ id }),
      insert: (user) => this.insertUser(user),
      save: (user) => this.saveUser(user),
    };
    this.businesses = {
      insert: (business) => this.insertBusiness(business),
    };
    this.sessions = {
      insert: (session) => this.insertSession(session),
      findByTokenHash: (tokenHash) => this.findSession(tokenHash),
      deleteByTokenHash: (tokenHash) => this.sessionRepo().delete({ tokenHash }).then(() => undefined),
      deleteById: (id) => this.sessionRepo().delete({ id }).then(() => undefined),
      deleteAllForUser: (userId) => this.sessionRepo().delete({ userId }).then(() => undefined),
    };
    this.emailTokens = {
      insert: (token) => this.insertToken(token),
      save: (token) => this.saveToken(token),
      saveAll: async (tokens) => {
        for (const token of tokens) await this.saveToken(token);
      },
      findById: (id) => this.findToken({ id }),
      findByHash: (tokenHash, type) => this.findToken({ tokenHash, type }),
      findUnused: (userId, type) => this.findUnusedTokens(userId, type),
    };
  }

  private userRepo(): Repository<UserOrm> {
    return this.manager.getRepository(UserOrm);
  }

  private businessRepo(): Repository<BusinessOrm> {
    return this.manager.getRepository(BusinessOrm);
  }

  private sessionRepo(): Repository<SessionOrm> {
    return this.manager.getRepository(SessionOrm);
  }

  private tokenRepo(): Repository<EmailTokenOrm> {
    return this.manager.getRepository(EmailTokenOrm);
  }

  private async findUser(where: { email: string } | { id: string }): Promise<UserAccount | null> {
    const row = await this.userRepo().findOne({ where });
    if (!row) return null;
    const snapshot: UserSnapshot = {
      id: row.id,
      email: row.email,
      passwordHash: row.passwordHash,
      emailVerified: row.emailVerified,
      onboardingCompleted: row.onboardingCompleted,
      failedLoginAttempts: row.failedLoginAttempts,
      lockedUntil: row.lockedUntil,
      verifyEmailSentAt: row.verifyEmailSentAt,
      passwordResetSentAt: row.passwordResetSentAt,
    };
    return UserAccount.restore(snapshot);
  }

  private async insertUser(user: UserAccount): Promise<void> {
    const snapshot = user.toSnapshot();
    try {
      await this.userRepo().insert({ ...snapshot, createdAt: new Date() });
    } catch (error) {
      if (isUniqueViolation(error)) throw new AuthFailure('email_taken', EMAIL_TAKEN);
      throw error;
    }
  }

  private async saveUser(user: UserAccount): Promise<void> {
    const snapshot = user.toSnapshot();
    await this.userRepo().update(snapshot.id, {
      passwordHash: snapshot.passwordHash,
      emailVerified: snapshot.emailVerified,
      onboardingCompleted: snapshot.onboardingCompleted,
      failedLoginAttempts: snapshot.failedLoginAttempts,
      lockedUntil: snapshot.lockedUntil,
      verifyEmailSentAt: snapshot.verifyEmailSentAt,
      passwordResetSentAt: snapshot.passwordResetSentAt,
    });
  }

  private async insertBusiness(business: BusinessAccount): Promise<void> {
    await this.businessRepo().insert({
      id: business.id,
      userId: business.userId,
      createdAt: new Date(),
    });
  }

  private async insertSession(session: UserSession): Promise<void> {
    await this.sessionRepo().insert({
      id: session.id,
      userId: session.userId,
      tokenHash: session.tokenHash,
      expiresAt: session.expiresAt,
      createdAt: new Date(),
    });
  }

  private async findSession(tokenHash: string): Promise<UserSession | null> {
    const row = await this.sessionRepo().findOne({ where: { tokenHash } });
    if (!row) return null;
    return UserSession.open({
      id: row.id,
      userId: row.userId,
      tokenHash: row.tokenHash,
      expiresAt: row.expiresAt,
    });
  }

  private async insertToken(token: EmailToken): Promise<void> {
    const snapshot = token.toSnapshot();
    await this.tokenRepo().insert({ ...snapshot, createdAt: new Date() });
  }

  private async saveToken(token: EmailToken): Promise<void> {
    const snapshot = token.toSnapshot();
    await this.tokenRepo().update(snapshot.id, { usedAt: snapshot.usedAt });
  }

  private async findToken(
    where: { id: string } | { tokenHash: string; type: EmailTokenType },
  ): Promise<EmailToken | null> {
    const row = await this.tokenRepo().findOne({ where });
    if (!row) return null;
    return EmailToken.restore({
      id: row.id,
      userId: row.userId,
      type: asTokenType(row.type),
      tokenHash: row.tokenHash,
      expiresAt: row.expiresAt,
      usedAt: row.usedAt,
    });
  }

  private async findUnusedTokens(userId: string, type: EmailTokenType): Promise<EmailToken[]> {
    const rows = await this.tokenRepo().find({
      where: { userId, type, usedAt: IsNull() },
    });
    return rows.map((row) =>
      EmailToken.restore({
        id: row.id,
        userId: row.userId,
        type: asTokenType(row.type),
        tokenHash: row.tokenHash,
        expiresAt: row.expiresAt,
        usedAt: row.usedAt,
      }),
    );
  }
}

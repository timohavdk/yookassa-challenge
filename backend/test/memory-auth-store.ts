import { AuthFailure } from '../src/auth/domain/auth-failure';
import { BusinessAccount } from '../src/auth/domain/business-account';
import {
  EmailToken,
  EmailTokenSnapshot,
  EmailTokenType,
} from '../src/auth/domain/email-token';
import { EMAIL_TAKEN } from '../src/auth/domain/messages';
import { UserAccount, UserSnapshot } from '../src/auth/domain/user-account';
import { UserSession } from '../src/auth/domain/user-session';
import { AuthRepositories, UnitOfWork } from '../src/auth/application/ports';

export class MemoryAuthStore implements UnitOfWork {
  users: UserSnapshot[] = [];
  businesses: { id: string; userId: string }[] = [];
  sessions: { id: string; userId: string; tokenHash: string; expiresAt: Date }[] = [];
  tokens: EmailTokenSnapshot[] = [];
  readonly repositories: AuthRepositories;

  constructor() {
    this.repositories = {
      users: {
        findByEmail: async (email) => this.restoreUser(this.users.find((row) => row.email === email)),
        findById: async (id) => this.restoreUser(this.users.find((row) => row.id === id)),
        insert: async (user) => {
          const snapshot = user.toSnapshot();
          if (this.users.some((row) => row.email === snapshot.email)) {
            throw new AuthFailure('email_taken', EMAIL_TAKEN);
          }
          this.users.push(snapshot);
        },
        save: async (user) => {
          const snapshot = user.toSnapshot();
          const index = this.users.findIndex((row) => row.id === snapshot.id);
          if (index < 0) throw new Error(`User ${snapshot.id} is missing`);
          this.users[index] = snapshot;
        },
      },
      businesses: {
        insert: async (business: BusinessAccount) => {
          this.businesses.push({ id: business.id, userId: business.userId });
        },
      },
      sessions: {
        insert: async (session: UserSession) => {
          this.sessions.push({
            id: session.id,
            userId: session.userId,
            tokenHash: session.tokenHash,
            expiresAt: new Date(session.expiresAt.getTime()),
          });
        },
        findByTokenHash: async (tokenHash) => {
          const row = this.sessions.find((item) => item.tokenHash === tokenHash);
          if (!row) return null;
          return UserSession.open({
            id: row.id,
            userId: row.userId,
            tokenHash: row.tokenHash,
            expiresAt: new Date(row.expiresAt.getTime()),
          });
        },
        deleteByTokenHash: async (tokenHash) => {
          this.sessions = this.sessions.filter((item) => item.tokenHash !== tokenHash);
        },
        deleteById: async (id) => {
          this.sessions = this.sessions.filter((item) => item.id !== id);
        },
        deleteAllForUser: async (userId) => {
          this.sessions = this.sessions.filter((item) => item.userId !== userId);
        },
      },
      emailTokens: {
        insert: async (token: EmailToken) => {
          this.tokens.push(token.toSnapshot());
        },
        save: async (token: EmailToken) => {
          const snapshot = token.toSnapshot();
          const index = this.tokens.findIndex((row) => row.id === snapshot.id);
          if (index < 0) throw new Error(`Token ${snapshot.id} is missing`);
          this.tokens[index] = snapshot;
        },
        saveAll: async (tokens: EmailToken[]) => {
          for (const token of tokens) {
            const snapshot = token.toSnapshot();
            const index = this.tokens.findIndex((row) => row.id === snapshot.id);
            if (index < 0) throw new Error(`Token ${snapshot.id} is missing`);
            this.tokens[index] = snapshot;
          }
        },
        findById: async (id) => this.restoreToken(this.tokens.find((row) => row.id === id)),
        findByHash: async (tokenHash, type) =>
          this.restoreToken(
            this.tokens.find((row) => row.tokenHash === tokenHash && row.type === type),
          ),
        findUnused: async (userId, type: EmailTokenType) =>
          this.tokens
            .filter((row) => row.userId === userId && row.type === type && row.usedAt === null)
            .map((row) => EmailToken.restore(row)),
      },
    };
  }

  async transaction<T>(work: (repos: AuthRepositories) => Promise<T>): Promise<T> {
    const backup = {
      users: structuredClone(this.users),
      businesses: this.businesses.map((row) => ({ ...row })),
      sessions: this.sessions.map((row) => ({
        ...row,
        expiresAt: new Date(row.expiresAt.getTime()),
      })),
      tokens: structuredClone(this.tokens),
    };
    try {
      return await work(this.repositories);
    } catch (error) {
      this.users = backup.users;
      this.businesses = backup.businesses;
      this.sessions = backup.sessions;
      this.tokens = backup.tokens;
      throw error;
    }
  }

  private restoreUser(snapshot: UserSnapshot | undefined): UserAccount | null {
    return snapshot ? UserAccount.restore(snapshot) : null;
  }

  private restoreToken(snapshot: EmailTokenSnapshot | undefined): EmailToken | null {
    return snapshot ? EmailToken.restore(snapshot) : null;
  }
}

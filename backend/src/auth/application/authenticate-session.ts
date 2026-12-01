import { Inject, Injectable } from '@nestjs/common';
import { CurrentUser } from '../domain/current-user';
import {
  AUTH_REPOSITORIES,
  AuthRepositories,
  CLOCK,
  Clock,
  TOKEN_GENERATOR,
  TokenGenerator,
} from './ports';

@Injectable()
export class AuthenticateSession {
  constructor(
    @Inject(AUTH_REPOSITORIES) private readonly repos: AuthRepositories,
    @Inject(TOKEN_GENERATOR) private readonly tokens: TokenGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(rawToken: string | undefined): Promise<CurrentUser | null> {
    if (!rawToken) return null;
    const session = await this.repos.sessions.findByTokenHash(this.tokens.hash(rawToken));
    if (!session) return null;
    const now = this.clock.now();
    if (session.isExpired(now)) {
      await this.repos.sessions.deleteById(session.id);
      return null;
    }
    const user = await this.repos.users.findById(session.userId);
    return user ? user.toCurrentUser() : null;
  }
}

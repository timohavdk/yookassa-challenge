import { Inject, Injectable } from '@nestjs/common';
import {
  AUTH_REPOSITORIES,
  AuthRepositories,
  TOKEN_GENERATOR,
  TokenGenerator,
} from './ports';

@Injectable()
export class LogoutSession {
  constructor(
    @Inject(AUTH_REPOSITORIES) private readonly repos: AuthRepositories,
    @Inject(TOKEN_GENERATOR) private readonly tokens: TokenGenerator,
  ) {}

  async execute(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.repos.sessions.deleteByTokenHash(this.tokens.hash(rawToken));
  }
}

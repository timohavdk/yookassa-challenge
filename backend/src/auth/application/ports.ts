import { BusinessAccount } from '../domain/business-account';
import { EmailToken, EmailTokenType } from '../domain/email-token';
import { UserAccount } from '../domain/user-account';
import { UserSession } from '../domain/user-session';

export interface UserRepository {
  findByEmail(email: string): Promise<UserAccount | null>;
  findById(id: string): Promise<UserAccount | null>;
  insert(user: UserAccount): Promise<void>;
  save(user: UserAccount): Promise<void>;
}

export interface BusinessRepository {
  insert(business: BusinessAccount): Promise<void>;
}

export interface SessionRepository {
  insert(session: UserSession): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<UserSession | null>;
  deleteByTokenHash(tokenHash: string): Promise<void>;
  deleteById(id: string): Promise<void>;
  deleteAllForUser(userId: string): Promise<void>;
}

export interface EmailTokenRepository {
  insert(token: EmailToken): Promise<void>;
  save(token: EmailToken): Promise<void>;
  saveAll(tokens: EmailToken[]): Promise<void>;
  findById(id: string): Promise<EmailToken | null>;
  findByHash(tokenHash: string, type: EmailTokenType): Promise<EmailToken | null>;
  findUnused(userId: string, type: EmailTokenType): Promise<EmailToken[]>;
}

export interface AuthRepositories {
  users: UserRepository;
  businesses: BusinessRepository;
  sessions: SessionRepository;
  emailTokens: EmailTokenRepository;
}

export interface UnitOfWork {
  transaction<T>(work: (repos: AuthRepositories) => Promise<T>): Promise<T>;
}

export interface Mailer {
  send(message: { to: string; subject: string; text: string }): Promise<void>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, passwordHash: string): Promise<boolean>;
}

export interface TokenGenerator {
  random(): string;
  hash(value: string): string;
}

export interface IdGenerator {
  next(): string;
}

export interface Clock {
  now(): Date;
}

export interface AuthRuntime {
  frontendUrl: string;
  sessionTtlMs: number;
}

export const AUTH_REPOSITORIES = Symbol('AUTH_REPOSITORIES');
export const UNIT_OF_WORK = Symbol('UNIT_OF_WORK');
export const MAILER = Symbol('MAILER');
export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');
export const TOKEN_GENERATOR = Symbol('TOKEN_GENERATOR');
export const ID_GENERATOR = Symbol('ID_GENERATOR');
export const CLOCK = Symbol('CLOCK');
export const AUTH_RUNTIME = Symbol('AUTH_RUNTIME');

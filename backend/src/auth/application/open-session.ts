import { UserSession } from '../domain/user-session';
import { IdGenerator, SessionRepository, TokenGenerator } from './ports';

export async function openSession(
  sessions: SessionRepository,
  ids: IdGenerator,
  tokens: TokenGenerator,
  userId: string,
  expiresAt: Date,
): Promise<string> {
  const raw = tokens.random();
  await sessions.insert(
    UserSession.open({
      id: ids.next(),
      userId,
      tokenHash: tokens.hash(raw),
      expiresAt,
    }),
  );
  return raw;
}

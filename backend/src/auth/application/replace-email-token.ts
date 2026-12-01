import { EmailToken, EmailTokenType } from '../domain/email-token';
import { EmailTokenRepository, IdGenerator, TokenGenerator } from './ports';

export async function replaceEmailToken(
  tokens: EmailTokenRepository,
  ids: IdGenerator,
  generator: TokenGenerator,
  userId: string,
  type: EmailTokenType,
  ttlMs: number,
  now: Date,
): Promise<string> {
  const previous = await tokens.findUnused(userId, type);
  const usedAt = now;
  for (const item of previous) item.markUsed(usedAt);
  if (previous.length > 0) await tokens.saveAll(previous);

  const raw = generator.random();
  await tokens.insert(
    EmailToken.issue({
      id: ids.next(),
      userId,
      type,
      tokenHash: generator.hash(raw),
      expiresAt: new Date(now.getTime() + ttlMs),
    }),
  );
  return raw;
}

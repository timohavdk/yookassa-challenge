import { AuthFailure } from '../domain/auth-failure';
import { TOKEN_INVALID } from '../domain/messages';
import { EmailTokenRepository } from './ports';

export async function consumeEmailToken(
  tokens: EmailTokenRepository,
  tokenId: string,
  now: Date,
): Promise<void> {
  const fresh = await tokens.findById(tokenId);
  if (!fresh || !fresh.isUsable(now)) {
    throw new AuthFailure('token_invalid', TOKEN_INVALID);
  }
  fresh.markUsed(now);
  await tokens.save(fresh);
}

import { createHash, timingSafeEqual } from 'crypto';

export function hashWebhookSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

/** Сравнивает заголовок webhook с сохранённым хешем, не с открытым секретом. */
export function webhookSecretMatches(secret: string | undefined, hash: string | null): boolean {
  if (!hash) return false;
  const actual = Buffer.from(hashWebhookSecret(secret ?? ''), 'utf8');
  const expected = Buffer.from(hash, 'utf8');
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

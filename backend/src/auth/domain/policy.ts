export const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
export const RESET_TTL_MS = 60 * 60 * 1000;
export const RATE_WINDOW_MS = 60 * 1000;
export const MAX_LOGIN_FAILURES = 5;
export const LOCK_MS = 15 * 60 * 1000;

export function retryAfterSeconds(
  sentAt: Date | null,
  nowMs: number,
  windowMs = RATE_WINDOW_MS,
): number | null {
  if (!sentAt) return null;
  const elapsed = nowMs - sentAt.getTime();
  if (elapsed >= windowMs) return null;
  return Math.max(1, Math.ceil((windowMs - elapsed) / 1000));
}

import type { Request, Response } from 'express';

export const SESSION_COOKIE = 'session';

export function sessionTtlMs(): number {
  const days = Number(process.env.SESSION_TTL_DAYS || 7);
  if (!Number.isFinite(days) || days <= 0) {
    return 7 * 24 * 60 * 60 * 1000;
  }
  return days * 24 * 60 * 60 * 1000;
}

export function sessionCookieBase() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: process.env.NODE_ENV === 'production',
  };
}

export function readSessionCookie(req: Request): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    if (name !== SESSION_COOKIE) continue;
    const raw = part.slice(eq + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}

export function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    ...sessionCookieBase(),
    maxAge: sessionTtlMs(),
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, sessionCookieBase());
}

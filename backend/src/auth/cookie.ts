import type { Response } from 'express';
import type { Request } from 'express';

export const SESSION_COOKIE = 'session';

type CookieConfig = {
  sessionTtlMs: number;
  sessionCookieSecure: boolean;
};

function sessionCookieBase(config: CookieConfig) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: config.sessionCookieSecure,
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

export function setSessionCookie(res: Response, token: string, config: CookieConfig) {
  res.cookie(SESSION_COOKIE, token, {
    ...sessionCookieBase(config),
    maxAge: config.sessionTtlMs,
  });
}

export function clearSessionCookie(res: Response, config: CookieConfig) {
  res.clearCookie(SESSION_COOKIE, sessionCookieBase(config));
}

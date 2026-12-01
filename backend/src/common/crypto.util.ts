import { createHash, randomBytes } from 'crypto';

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function randomToken(): string {
  return randomBytes(32).toString('hex');
}

export function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as {
    code?: string;
    message?: string;
    driverError?: { code?: string; message?: string };
  };
  const code = candidate.code ?? candidate.driverError?.code ?? '';
  const message = `${candidate.message ?? ''} ${candidate.driverError?.message ?? ''}`;
  return (
    code === '23505' ||
    code.startsWith('SQLITE_CONSTRAINT') ||
    message.includes('UNIQUE')
  );
}

export function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as {
    code?: string;
    message?: string;
    driverError?: { code?: string; message?: string };
  };
  const code = candidate.code ?? candidate.driverError?.code ?? '';
  const message = `${candidate.message ?? ''} ${candidate.driverError?.message ?? ''}`;
  return code === '23505' || message.includes('UNIQUE');
}

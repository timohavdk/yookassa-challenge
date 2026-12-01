export function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function normalizeEmail(value: unknown): string {
  return asString(value).trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  if (!email || email.length > 320) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function passwordProblem(
  password: string,
  confirmation: string,
): string | null {
  if (password !== confirmation) return 'Пароли не совпадают';
  const strong =
    password.length >= 8 && /\p{L}/u.test(password) && /\d/.test(password);
  if (!strong) {
    return 'Пароль должен содержать минимум 8 символов, хотя бы одну букву и одну цифру';
  }
  return null;
}

export function bcryptRounds(): number {
  return process.env.NODE_ENV === 'test' ? 4 : 10;
}

export const PASSWORD_MISMATCH = 'Пароли не совпадают';
export const PASSWORD_WEAK =
  'Пароль должен содержать минимум 8 символов, хотя бы одну букву и одну цифру';

export function passwordStrengthProblem(password: string): string | null {
  const strong =
    password.length >= 8 && /\p{L}/u.test(password) && /\d/.test(password);
  if (!strong) return PASSWORD_WEAK;
  return null;
}

export function passwordProblem(
  password: string,
  confirmation: string,
): string | null {
  if (password !== confirmation) return PASSWORD_MISMATCH;
  return passwordStrengthProblem(password);
}

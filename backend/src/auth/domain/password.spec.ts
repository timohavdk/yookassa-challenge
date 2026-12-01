import { PASSWORD_MISMATCH, PASSWORD_WEAK, passwordProblem, passwordStrengthProblem } from './password';

describe('password rules', () => {
  it('requires a match only when a confirmation is checked', () => {
    expect(passwordProblem('newpass99', 'newpass99')).toBeNull();
    expect(passwordProblem('newpass99', '')).toBe(PASSWORD_MISMATCH);
    expect(passwordStrengthProblem('newpass99')).toBeNull();
    expect(passwordStrengthProblem('short')).toBe(PASSWORD_WEAK);
    expect(passwordProblem('пароль123', 'пароль123')).toBeNull();
    expect(passwordStrengthProblem('abcdefgh')).toBe(PASSWORD_WEAK);
    expect(passwordStrengthProblem('12345678')).toBe(PASSWORD_WEAK);
  });
});

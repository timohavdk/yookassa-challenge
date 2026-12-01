import { ApiException } from '../../common/api.exception';
import { PASSWORD_MISMATCH, PASSWORD_WEAK } from '../domain/password';
import { createAuthValidationPipe } from './auth-validation';
import { ConfirmPasswordResetDto, RegisterDto } from './auth.dto';

describe('auth validation', () => {
  const pipe = createAuthValidationPipe();
  const meta = (metatype: new () => object) => ({ type: 'body' as const, metatype });

  it('rejects a bad registration email and a password mismatch before a weak password', async () => {
    await expect(
      pipe.transform(
        { email: 'not-an-email', password: 'secret12', passwordConfirmation: 'secret12' },
        meta(RegisterDto),
      ),
    ).rejects.toEqual(expect.any(ApiException));

    try {
      await pipe.transform(
        { email: 'not-an-email', password: 'secret12', passwordConfirmation: 'secret12' },
        meta(RegisterDto),
      );
    } catch (error) {
      expect(error).toBeInstanceOf(ApiException);
      expect((error as ApiException).getResponse()).toEqual({
        code: 'email_invalid',
        message: 'Некорректный email',
      });
    }

    try {
      await pipe.transform(
        { email: 'owner@example.com', password: 'secret12', passwordConfirmation: 'secret123' },
        meta(RegisterDto),
      );
    } catch (error) {
      expect((error as ApiException).getResponse()).toEqual({
        code: 'password_invalid',
        message: PASSWORD_MISMATCH,
      });
    }

    try {
      await pipe.transform(
        { email: 'owner@example.com', password: 'abcdefgh', passwordConfirmation: 'abcdefgh' },
        meta(RegisterDto),
      );
    } catch (error) {
      expect((error as ApiException).getResponse()).toEqual({
        code: 'password_invalid',
        message: PASSWORD_WEAK,
      });
    }
  });

  it('accepts a reset body of token and password and ignores passwordConfirmation', async () => {
    const accepted = await pipe.transform(
      { token: 'abc', password: 'short', passwordConfirmation: 'other' },
      meta(ConfirmPasswordResetDto),
    );
    expect(accepted.token).toBe('abc');
    expect(accepted.password).toBe('short');
    expect(accepted).not.toHaveProperty('passwordConfirmation');
  });
});

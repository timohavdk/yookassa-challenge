import { INVALID_CREDENTIALS, LOGIN_LIMIT } from '../domain/messages';
import { LOCK_MS } from '../domain/policy';
import { LoginThrottle } from './login-throttle';

describe('LoginThrottle', () => {
  const now = Date.parse('2026-06-01T00:00:00.000Z');

  it('locks an unknown email on the fifth failure without a stored account', () => {
    const throttle = new LoginThrottle();
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const error = throttle.failure('missing@example.com', now);
      expect(error.code).toBe('invalid_credentials');
      expect(error.message).toBe(INVALID_CREDENTIALS);
    }
    const blocked = throttle.failure('missing@example.com', now);
    expect(blocked.code).toBe('rate_limited');
    expect(blocked.message).toBe(LOGIN_LIMIT);
    expect(blocked.retryAfterSeconds).toBe(Math.ceil(LOCK_MS / 1000));
    expect(throttle.remaining('missing@example.com', now)).toBe(
      Math.ceil(LOCK_MS / 1000),
    );
  });
});

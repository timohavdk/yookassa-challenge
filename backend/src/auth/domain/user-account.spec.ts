import { LOCK_MS } from './policy';
import { UserAccount } from './user-account';

describe('UserAccount', () => {
  const now = new Date('2026-06-01T00:00:00.000Z');

  function account() {
    return UserAccount.register({
      id: 'user-1',
      email: '  A@Example.com ',
      passwordHash: 'hashed:secret12',
    });
  }

  it('registers an unverified account with a normalized email', () => {
    const user = account();
    expect(user.email).toBe('a@example.com');
    expect(user.isEmailVerified()).toBe(false);
    expect(user.onboardingCompleted).toBe(false);
    expect(user.toSnapshot().failedLoginAttempts).toBe(0);
  });

  it('locks the fifth bad password and clears the counter when the lock expires', () => {
    const user = account();
    for (let attempt = 0; attempt < 4; attempt += 1) {
      expect(user.rejectPassword(now)).toEqual({ outcome: 'invalid' });
    }
    expect(user.rejectPassword(now)).toEqual({
      outcome: 'locked',
      retryAfterSeconds: Math.ceil(LOCK_MS / 1000),
    });
    expect(user.lockRetrySeconds(now)).toBe(Math.ceil(LOCK_MS / 1000));

    const later = new Date(now.getTime() + LOCK_MS + 1);
    expect(user.lockRetrySeconds(later)).toBeNull();
    user.releaseExpiredLock(later);
    expect(user.toSnapshot().failedLoginAttempts).toBe(0);
    expect(user.toSnapshot().lockedUntil).toBeNull();
  });

  it('treats a new password as proof of the email address', () => {
    const user = account();
    user.rejectPassword(now);
    user.applyNewPassword('hashed:newpass99');
    const snapshot = user.toSnapshot();
    expect(snapshot.passwordHash).toBe('hashed:newpass99');
    expect(snapshot.emailVerified).toBe(true);
    expect(snapshot.failedLoginAttempts).toBe(0);
    expect(snapshot.lockedUntil).toBeNull();
  });
});

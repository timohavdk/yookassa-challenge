import { EmailToken, EmailTokenType } from '../domain/email-token';
import { PASSWORD_WEAK } from '../domain/password';
import { UserAccount } from '../domain/user-account';
import { MemoryAuthStore } from '../../../test/memory-auth-store';
import { ConfirmPasswordReset } from './confirm-password-reset';
import { AuthRuntime, Clock, IdGenerator, PasswordHasher, TokenGenerator } from './ports';

describe('ConfirmPasswordReset', () => {
  const now = new Date('2026-06-01T00:00:00.000Z');
  const runtime: AuthRuntime = {
    frontendUrl: 'http://localhost:3000',
    sessionTtlMs: 7 * 24 * 60 * 60 * 1000,
  };
  const hasher: PasswordHasher = {
    hash: async (password) => `hashed:${password}`,
    verify: async () => false,
  };
  const tokens: TokenGenerator = {
    random: () => 'new-session',
    hash: (value) => `hash:${value}`,
  };
  const ids: IdGenerator = { next: () => 'session-id' };
  const clock: Clock = { now: () => now };

  function seed(expiresAt: Date) {
    const store = new MemoryAuthStore();
    store.users.push(
      UserAccount.register({
        id: 'user-1',
        email: 'owner@example.com',
        passwordHash: 'hashed:secret12',
      }).toSnapshot(),
    );
    store.tokens.push(
      EmailToken.issue({
        id: 'token-1',
        userId: 'user-1',
        type: EmailTokenType.Reset,
        tokenHash: 'hash:raw-token',
        expiresAt,
      }).toSnapshot(),
    );
    store.sessions.push(
      {
        id: 'old-1',
        userId: 'user-1',
        tokenHash: 'hash:old-1',
        expiresAt: new Date(now.getTime() + 1000),
      },
      {
        id: 'old-2',
        userId: 'user-1',
        tokenHash: 'hash:old-2',
        expiresAt: new Date(now.getTime() + 1000),
      },
    );
    const confirm = new ConfirmPasswordReset(
      store.repositories,
      store,
      hasher,
      tokens,
      ids,
      clock,
      runtime,
    );
    return { store, confirm };
  }

  it('accepts token and password, replaces every session, and verifies the email', async () => {
    const { store, confirm } = seed(new Date(now.getTime() + 60_000));
    const result = await confirm.execute({ token: 'raw-token', password: 'newpass99' });

    expect(result).toEqual({
      sessionToken: 'new-session',
      email: 'owner@example.com',
      onboardingCompleted: false,
    });
    expect(store.users[0].passwordHash).toBe('hashed:newpass99');
    expect(store.users[0].emailVerified).toBe(true);
    expect(store.users[0].failedLoginAttempts).toBe(0);
    expect(store.sessions).toEqual([
      {
        id: 'session-id',
        userId: 'user-1',
        tokenHash: 'hash:new-session',
        expiresAt: new Date(now.getTime() + runtime.sessionTtlMs),
      },
    ]);
    expect(store.tokens[0].type).toBe(EmailTokenType.Reset);
    expect(store.tokens[0].usedAt).toEqual(now);

    await expect(
      confirm.execute({ token: 'raw-token', password: 'newpass99' }),
    ).rejects.toMatchObject({ code: 'token_invalid' });
    expect(store.sessions).toHaveLength(1);
  });

  it('rejects an expired link before checking the new password', async () => {
    const { store, confirm } = seed(new Date(now.getTime() - 1000));
    await expect(
      confirm.execute({ token: 'raw-token', password: 'short' }),
    ).rejects.toMatchObject({ code: 'token_invalid' });
    expect(store.users[0].emailVerified).toBe(false);
    expect(store.users[0].passwordHash).toBe('hashed:secret12');
    expect(store.sessions).toHaveLength(2);
  });

  it('rejects a weak password after the token is valid and does not require a confirmation', async () => {
    const { store, confirm } = seed(new Date(now.getTime() + 60_000));
    await expect(
      confirm.execute({ token: 'raw-token', password: 'short' }),
    ).rejects.toMatchObject({ code: 'password_invalid', message: PASSWORD_WEAK });
    expect(store.users[0].passwordHash).toBe('hashed:secret12');
    expect(store.tokens[0].usedAt).toBeNull();
  });
});

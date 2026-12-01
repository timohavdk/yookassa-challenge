import { EmailTokenType } from '../domain/email-token';
import { MailDeliveryFailed } from '../../mail/mail-delivery-failed';
import { MemoryAuthStore } from '../../../test/memory-auth-store';
import { AuthRuntime, Clock, IdGenerator, Mailer, PasswordHasher, TokenGenerator } from './ports';
import { RegisterUser } from './register-user';

describe('RegisterUser', () => {
  const now = new Date('2026-06-01T00:00:00.000Z');
  const runtime: AuthRuntime = {
    frontendUrl: 'http://localhost:3000',
    sessionTtlMs: 7 * 24 * 60 * 60 * 1000,
  };

  function setup(mailer: Mailer) {
    const store = new MemoryAuthStore();
    let sequence = 0;
    const ids: IdGenerator = { next: () => `id-${++sequence}` };
    let tokensIssued = 0;
    const tokens: TokenGenerator = {
      random: () => `raw-${++tokensIssued}`,
      hash: (value) => `hash:${value}`,
    };
    const hasher: PasswordHasher = {
      hash: async (password) => `hashed:${password}`,
      verify: async (password, passwordHash) => passwordHash === `hashed:${password}`,
    };
    const clock: Clock = { now: () => now };
    const register = new RegisterUser(
      store.repositories,
      store,
      mailer,
      hasher,
      tokens,
      ids,
      clock,
      runtime,
    );
    return { store, register };
  }

  it('returns the account only after the confirmation email is sent and opens no session', async () => {
    const sent: string[] = [];
    const { store, register } = setup({
      send: async (message) => {
        sent.push(message.text);
      },
    });

    const result = await register.execute({
      email: '  Mixed@Example.com ',
      password: 'пароль123',
    });

    expect(result).toEqual({ email: 'mixed@example.com' });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('http://localhost:3000/auth/verify?token=raw-1');
    expect(store.users).toHaveLength(1);
    expect(store.users[0].emailVerified).toBe(false);
    expect(store.users[0].onboardingCompleted).toBe(false);
    expect(store.businesses).toEqual([{ id: 'id-2', userId: 'id-1' }]);
    expect(store.tokens).toHaveLength(1);
    expect(store.tokens[0].type).toBe(EmailTokenType.Verify);
    expect(store.sessions).toHaveLength(0);
  });

  it('rolls the account back when the confirmation email fails so a retry is not a conflict', async () => {
    let fail = true;
    const { store, register } = setup({
      send: async () => {
        if (fail) throw new MailDeliveryFailed();
      },
    });

    await expect(
      register.execute({ email: 'owner@example.com', password: 'secret12' }),
    ).rejects.toBeInstanceOf(MailDeliveryFailed);
    expect(store.users).toHaveLength(0);
    expect(store.businesses).toHaveLength(0);
    expect(store.tokens).toHaveLength(0);
    expect(store.sessions).toHaveLength(0);

    fail = false;
    await expect(
      register.execute({ email: 'owner@example.com', password: 'secret12' }),
    ).resolves.toEqual({ email: 'owner@example.com' });
    expect(store.users).toHaveLength(1);
    expect(store.sessions).toHaveLength(0);
  });
});

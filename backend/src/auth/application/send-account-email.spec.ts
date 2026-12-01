import { EmailTokenType } from '../domain/email-token';
import { UserAccount } from '../domain/user-account';
import { VERIFY_TTL_MS } from '../domain/policy';
import { MailDeliveryFailed } from '../../mail/mail-delivery-failed';
import { MemoryAuthStore } from '../../../test/memory-auth-store';
import { replaceEmailToken } from './replace-email-token';
import { sendAccountEmail } from './send-account-email';

describe('sendAccountEmail', () => {
  const now = new Date('2026-06-01T00:00:00.000Z');

  it('reverts the sent timestamp for resend and reset when delivery fails and keeps the issued token', async () => {
    const store = new MemoryAuthStore();
    const user = UserAccount.register({
      id: 'user-1',
      email: 'owner@example.com',
      passwordHash: 'hashed:secret12',
    });
    store.users.push(user.toSnapshot());
    let sequence = 0;
    const ids = { next: () => `token-${++sequence}` };
    let rawCount = 0;
    const tokens = {
      random: () => `raw-${++rawCount}`,
      hash: (value: string) => `hash:${value}`,
    };
    let fail = true;

    const deliver = (type: typeof EmailTokenType.Verify | typeof EmailTokenType.Reset) =>
      sendAccountEmail({
        user,
        now,
        markSent: (account, at) =>
          type === EmailTokenType.Verify ? account.markVerifySent(at) : account.markResetSent(at),
        clearSent: (account) =>
          type === EmailTokenType.Verify ? account.clearVerifySent() : account.clearResetSent(),
        saveUser: (account) => store.repositories.users.save(account),
        issueToken: () =>
          replaceEmailToken(
            store.repositories.emailTokens,
            ids,
            tokens,
            user.id,
            type,
            VERIFY_TTL_MS,
            now,
          ),
        send: async () => {
          if (fail) throw new MailDeliveryFailed();
        },
      });

    await expect(deliver(EmailTokenType.Verify)).rejects.toBeInstanceOf(MailDeliveryFailed);
    expect(store.users[0].verifyEmailSentAt).toBeNull();
    expect(store.tokens).toHaveLength(1);
    expect(store.tokens[0].type).toBe(EmailTokenType.Verify);
    expect(user.verifyRetrySeconds(now)).toBeNull();

    fail = false;
    await deliver(EmailTokenType.Reset);
    expect(store.users[0].passwordResetSentAt).toEqual(now);
    expect(store.tokens.map((token) => token.type)).toEqual([
      EmailTokenType.Verify,
      EmailTokenType.Reset,
    ]);
  });
});

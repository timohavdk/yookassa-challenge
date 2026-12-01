import { UserAccount } from '../domain/user-account';

export async function sendAccountEmail(input: {
  user: UserAccount;
  now: Date;
  markSent: (user: UserAccount, now: Date) => void;
  clearSent: (user: UserAccount) => void;
  saveUser: (user: UserAccount) => Promise<void>;
  issueToken: () => Promise<string>;
  send: (rawToken: string) => Promise<void>;
}): Promise<void> {
  input.markSent(input.user, input.now);
  await input.saveUser(input.user);
  const rawToken = await input.issueToken();
  try {
    await input.send(rawToken);
  } catch (error) {
    input.clearSent(input.user);
    await input.saveUser(input.user);
    throw error;
  }
}

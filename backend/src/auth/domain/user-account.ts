import { CurrentUser } from './current-user';
import { normalizeEmail } from './email-address';
import { LOCK_MS, MAX_LOGIN_FAILURES, retryAfterSeconds } from './policy';

export interface UserSnapshot {
  id: string;
  email: string;
  passwordHash: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  verifyEmailSentAt: Date | null;
  passwordResetSentAt: Date | null;
}

function copyDate(value: Date | null): Date | null {
  return value ? new Date(value.getTime()) : null;
}

export class UserAccount {
  private constructor(private readonly state: UserSnapshot) {}

  static register(input: {
    id: string;
    email: string;
    passwordHash: string;
  }): UserAccount {
    return new UserAccount({
      id: input.id,
      email: normalizeEmail(input.email),
      passwordHash: input.passwordHash,
      emailVerified: false,
      onboardingCompleted: false,
      failedLoginAttempts: 0,
      lockedUntil: null,
      verifyEmailSentAt: null,
      passwordResetSentAt: null,
    });
  }

  static restore(snapshot: UserSnapshot): UserAccount {
    return new UserAccount({
      ...snapshot,
      lockedUntil: copyDate(snapshot.lockedUntil),
      verifyEmailSentAt: copyDate(snapshot.verifyEmailSentAt),
      passwordResetSentAt: copyDate(snapshot.passwordResetSentAt),
    });
  }

  toSnapshot(): UserSnapshot {
    return {
      ...this.state,
      lockedUntil: copyDate(this.state.lockedUntil),
      verifyEmailSentAt: copyDate(this.state.verifyEmailSentAt),
      passwordResetSentAt: copyDate(this.state.passwordResetSentAt),
    };
  }

  get id(): string {
    return this.state.id;
  }

  get email(): string {
    return this.state.email;
  }

  get passwordHash(): string {
    return this.state.passwordHash;
  }

  get onboardingCompleted(): boolean {
    return this.state.onboardingCompleted;
  }

  isEmailVerified(): boolean {
    return this.state.emailVerified;
  }

  toCurrentUser(): CurrentUser {
    return {
      id: this.id,
      email: this.email,
      onboardingCompleted: this.onboardingCompleted,
    };
  }

  lockRetrySeconds(now: Date): number | null {
    if (!this.state.lockedUntil) return null;
    const until = this.state.lockedUntil.getTime();
    if (until <= now.getTime()) return null;
    return Math.max(1, Math.ceil((until - now.getTime()) / 1000));
  }

  releaseExpiredLock(now: Date): void {
    if (this.state.lockedUntil && this.state.lockedUntil.getTime() <= now.getTime()) {
      this.state.failedLoginAttempts = 0;
      this.state.lockedUntil = null;
    }
  }

  rejectPassword(
    now: Date,
  ): { outcome: 'invalid' } | { outcome: 'locked'; retryAfterSeconds: number } {
    this.state.failedLoginAttempts += 1;
    if (this.state.failedLoginAttempts >= MAX_LOGIN_FAILURES) {
      this.state.lockedUntil = new Date(now.getTime() + LOCK_MS);
      return { outcome: 'locked', retryAfterSeconds: Math.ceil(LOCK_MS / 1000) };
    }
    return { outcome: 'invalid' };
  }

  acceptPassword(): void {
    this.state.failedLoginAttempts = 0;
    this.state.lockedUntil = null;
  }

  markEmailVerified(): void {
    this.state.emailVerified = true;
  }

  applyNewPassword(passwordHash: string): void {
    this.state.passwordHash = passwordHash;
    this.state.emailVerified = true;
    this.state.failedLoginAttempts = 0;
    this.state.lockedUntil = null;
  }

  verifyRetrySeconds(now: Date): number | null {
    return retryAfterSeconds(this.state.verifyEmailSentAt, now.getTime());
  }

  markVerifySent(now: Date): void {
    this.state.verifyEmailSentAt = now;
  }

  clearVerifySent(): void {
    this.state.verifyEmailSentAt = null;
  }

  resetRetrySeconds(now: Date): number | null {
    return retryAfterSeconds(this.state.passwordResetSentAt, now.getTime());
  }

  markResetSent(now: Date): void {
    this.state.passwordResetSentAt = now;
  }

  clearResetSent(): void {
    this.state.passwordResetSentAt = null;
  }
}

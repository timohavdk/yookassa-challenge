import { Injectable } from '@nestjs/common';
import { AuthFailure, rateLimited } from '../domain/auth-failure';
import { INVALID_CREDENTIALS, LOGIN_LIMIT } from '../domain/messages';
import { LOCK_MS, MAX_LOGIN_FAILURES } from '../domain/policy';

type LoginBucket = { failures: number; lockedUntil: number };

@Injectable()
export class LoginThrottle {
  private readonly buckets = new Map<string, LoginBucket>();

  remaining(email: string, nowMs: number): number | null {
    const bucket = this.buckets.get(email);
    if (!bucket) return null;
    if (bucket.lockedUntil > nowMs) {
      return Math.max(1, Math.ceil((bucket.lockedUntil - nowMs) / 1000));
    }
    if (bucket.lockedUntil > 0) {
      bucket.failures = 0;
      bucket.lockedUntil = 0;
    }
    return null;
  }

  failure(email: string, nowMs: number): AuthFailure {
    const bucket = this.buckets.get(email) ?? { failures: 0, lockedUntil: 0 };
    bucket.failures += 1;
    if (bucket.failures >= MAX_LOGIN_FAILURES) {
      bucket.lockedUntil = nowMs + LOCK_MS;
      this.buckets.set(email, bucket);
      return rateLimited(LOGIN_LIMIT, Math.ceil(LOCK_MS / 1000));
    }
    this.buckets.set(email, bucket);
    return new AuthFailure('invalid_credentials', INVALID_CREDENTIALS);
  }
}

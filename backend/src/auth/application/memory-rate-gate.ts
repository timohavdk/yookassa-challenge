import { Injectable } from '@nestjs/common';
import { RATE_WINDOW_MS } from '../domain/policy';

export const VERIFY_RESEND_GATE = Symbol('VERIFY_RESEND_GATE');
export const RESET_REQUEST_GATE = Symbol('RESET_REQUEST_GATE');

@Injectable()
export class MemoryRateGate {
  private readonly hits = new Map<string, number>();

  consume(key: string, nowMs: number): number | null {
    const last = this.hits.get(key);
    if (last !== undefined && nowMs - last < RATE_WINDOW_MS) {
      return Math.max(1, Math.ceil((RATE_WINDOW_MS - (nowMs - last)) / 1000));
    }
    this.hits.set(key, nowMs);
    return null;
  }
}

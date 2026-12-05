import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { LINK_TTL_SECONDS } from '../contract';
import {
  CreatePaymentInput,
  CreatePaymentResult,
  CreateRefundInput,
  CreateRefundResult,
  PaymentGateway,
  PaymentSnapshot,
} from '../application/payment-gateway';

interface LocalPayment {
  paymentId: string;
  idempotencyKey: string;
  confirmationUrl: string;
  expiresAt: string;
  status: 'pending' | 'succeeded' | 'canceled';
}

interface LocalRefund {
  refundId: string;
  idempotencyKey: string;
}

/**
 * Локальная заглушка шлюза. Не открывает сеть и не вызывает инструменты MCP ЮKassa.
 * Повтор с тем же ключом идемпотентности возвращает тот же платёж.
 */
@Injectable()
export class LocalPaymentGateway implements PaymentGateway {
  private readonly payments = new Map<string, LocalPayment>();
  private readonly byKey = new Map<string, string>();
  private readonly refunds = new Map<string, LocalRefund>();
  private readonly refundsByKey = new Map<string, string>();
  private failPayment: string | null = null;
  private failRefund: string | null = null;

  /** Следующий createPayment завершится ошибкой и не создаст платёж. Для тестов. */
  failNextPayment(message: string): void {
    this.failPayment = message;
  }

  /** Следующий createRefund завершится ошибкой. Для тестов. */
  failNextRefund(message: string): void {
    this.failRefund = message;
  }

  /** Меняет локальный статус без запроса в ЮKassa. Для тестов и проверки статусов. */
  settle(paymentId: string, status: 'pending' | 'succeeded' | 'canceled'): void {
    const payment = this.payments.get(paymentId);
    if (payment) payment.status = status;
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const existingId = this.byKey.get(input.idempotencyKey);
    const existing = existingId ? this.payments.get(existingId) : undefined;
    if (existing) {
      return {
        ok: true,
        paymentId: existing.paymentId,
        confirmationUrl: existing.confirmationUrl,
        expiresAt: existing.expiresAt,
      };
    }
    if (this.failPayment) {
      const message = this.failPayment;
      this.failPayment = null;
      return { ok: false, message };
    }
    const paymentId = `local_${randomUUID()}`;
    const payment: LocalPayment = {
      paymentId,
      idempotencyKey: input.idempotencyKey,
      confirmationUrl: `https://example.invalid/pay/${paymentId}`,
      expiresAt: new Date(Date.now() + LINK_TTL_SECONDS * 1000).toISOString(),
      status: 'pending',
    };
    this.payments.set(paymentId, payment);
    this.byKey.set(input.idempotencyKey, paymentId);
    return {
      ok: true,
      paymentId: payment.paymentId,
      confirmationUrl: payment.confirmationUrl,
      expiresAt: payment.expiresAt,
    };
  }

  async getPayment(paymentId: string): Promise<PaymentSnapshot> {
    const checkedAt = new Date().toISOString();
    const payment = this.payments.get(paymentId);
    if (!payment) return { status: 'pending', checkedAt };
    if (payment.status === 'pending' && Date.parse(payment.expiresAt) <= Date.now()) {
      payment.status = 'canceled';
    }
    return { status: payment.status, checkedAt };
  }

  async createRefund(input: CreateRefundInput): Promise<CreateRefundResult> {
    const existingId = this.refundsByKey.get(input.idempotencyKey);
    const existing = existingId ? this.refunds.get(existingId) : undefined;
    if (existing) return { ok: true, refundId: existing.refundId };
    if (this.failRefund) {
      const message = this.failRefund;
      this.failRefund = null;
      return { ok: false, message };
    }
    const refundId = `local_refund_${randomUUID()}`;
    this.refunds.set(refundId, { refundId, idempotencyKey: input.idempotencyKey });
    this.refundsByKey.set(input.idempotencyKey, refundId);
    return { ok: true, refundId };
  }
}

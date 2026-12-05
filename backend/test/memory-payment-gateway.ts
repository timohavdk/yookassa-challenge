import { randomUUID } from 'crypto';
import {
  CreatePaymentInput,
  CreatePaymentResult,
  ObservedRefund,
  PaymentGateway,
  PaymentSnapshot,
} from '../src/invoices/application/payment-gateway';

interface MemoryPayment {
  paymentId: string;
  idempotencyKey: string;
  confirmationUrl: string;
  status: 'pending' | 'succeeded' | 'canceled';
}

/** Тестовый шлюз. В продакшене платежи создаёт McpPaymentGateway. */
export class MemoryPaymentGateway implements PaymentGateway {
  private readonly payments = new Map<string, MemoryPayment>();
  private readonly byKey = new Map<string, string>();
  private readonly refunds = new Map<string, ObservedRefund[]>();
  private failPayment: string | null = null;

  failNextPayment(message: string): void {
    this.failPayment = message;
  }

  settle(paymentId: string, status: PaymentSnapshot['status']): void {
    const payment = this.payments.get(paymentId);
    if (payment) payment.status = status;
  }

  observeRefund(paymentId: string, amount: string): void {
    const list = this.refunds.get(paymentId) ?? [];
    list.push({ id: `refund_${list.length + 1}`, status: 'succeeded', amount });
    this.refunds.set(paymentId, list);
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const existingId = this.byKey.get(input.idempotencyKey);
    const existing = existingId ? this.payments.get(existingId) : undefined;
    if (existing) {
      return {
        ok: true,
        paymentId: existing.paymentId,
        confirmationUrl: existing.confirmationUrl,
        expiresAt: null,
      };
    }
    if (this.failPayment) {
      const message = this.failPayment;
      this.failPayment = null;
      return { ok: false, message };
    }
    const paymentId = `local_${randomUUID()}`;
    const payment: MemoryPayment = {
      paymentId,
      idempotencyKey: input.idempotencyKey,
      confirmationUrl: `https://example.invalid/pay/${paymentId}`,
      status: 'pending',
    };
    this.payments.set(paymentId, payment);
    this.byKey.set(input.idempotencyKey, paymentId);
    return {
      ok: true,
      paymentId,
      confirmationUrl: payment.confirmationUrl,
      expiresAt: null,
    };
  }

  async getPayment(_businessId: string, paymentId: string): Promise<PaymentSnapshot> {
    const payment = this.payments.get(paymentId);
    return {
      status: payment?.status ?? 'pending',
      checkedAt: new Date().toISOString(),
    };
  }

  async listRefunds(_businessId: string, paymentId: string): Promise<ObservedRefund[]> {
    return this.refunds.get(paymentId) ?? [];
  }
}

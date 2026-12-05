/**
 * Точка расширения для платежей.
 * Реализация не ходит в ЮKassa и не вызывает MCP: сеть появится вместе с подключением магазина.
 */

export interface CreatePaymentInput {
  idempotencyKey: string;
  amount: string;
  description: string;
  receiptContact: string | null;
}

export type CreatePaymentResult = {
  ok: true;
  paymentId: string;
  confirmationUrl: string;
  expiresAt: string;
} | {
  ok: false;
  message: string;
};

export interface PaymentSnapshot {
  status: 'pending' | 'succeeded' | 'canceled';
  checkedAt: string;
}

export interface CreateRefundInput {
  idempotencyKey: string;
  paymentId: string;
  amount: string;
}

export type CreateRefundResult = {
  ok: true;
  refundId: string;
} | {
  ok: false;
  message: string;
};

export interface PaymentGateway {
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  getPayment(paymentId: string): Promise<PaymentSnapshot>;
  createRefund(input: CreateRefundInput): Promise<CreateRefundResult>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

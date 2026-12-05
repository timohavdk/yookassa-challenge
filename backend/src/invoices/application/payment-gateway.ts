/**
 * Платежи и чтение возвратов идут через MCP ЮKassa.
 * Создать возврат через MCP нельзя.
 */

export interface CreatePaymentInput {
  businessId: string;
  idempotencyKey: string;
  amount: string;
  description: string;
}

export type CreatePaymentResult = {
  ok: true;
  paymentId: string;
  confirmationUrl: string;
  expiresAt: string | null;
} | {
  ok: false;
  message: string;
};

export interface PaymentSnapshot {
  status: 'pending' | 'succeeded' | 'canceled';
  checkedAt: string;
}

export class PaymentLookupFailed extends Error {
  constructor(readonly disconnected: boolean) {
    super(disconnected ? 'yookassa disconnected' : 'yookassa unavailable');
    this.name = 'PaymentLookupFailed';
  }
}

export interface ObservedRefund {
  id: string;
  status: string;
  amount: string;
}

export interface PaymentGateway {
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  getPayment(businessId: string, paymentId: string): Promise<PaymentSnapshot>;
  listRefunds(businessId: string, paymentId: string): Promise<ObservedRefund[]>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

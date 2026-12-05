import { Injectable } from '@nestjs/common';
import { McpCallFailed, McpUnauthorized } from '../../yookassa/application/yookassa-mcp';
import { McpToolCall } from '../../yookassa/application/mcp-tool-call';
import {
  CreatePaymentInput,
  CreatePaymentResult,
  ObservedRefund,
  PaymentGateway,
  PaymentLookupFailed,
  PaymentSnapshot,
} from '../application/payment-gateway';

const PAYMENT_FAILED = 'ЮKassa не ответила';
const DISCONNECTED = 'ЮKassa отключена';
const NO_LINK = 'ЮKassa не вернула ссылку на оплату';

@Injectable()
export class McpPaymentGateway implements PaymentGateway {
  constructor(private readonly tools: McpToolCall) {}

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const description = input.description.trim().slice(0, 128);
    const args: Record<string, unknown> = {
      amount: { value: input.amount, currency: 'RUB' },
    };
    if (description) args.description = description;
    try {
      const data = await this.tools.execute(input.businessId, 'create_payment', args);
      const paymentId = typeof data.id === 'string' ? data.id : '';
      const confirmationUrl = typeof data.confirmation_url === 'string' ? data.confirmation_url : '';
      if (!paymentId || !confirmationUrl) return { ok: false, message: NO_LINK };
      return { ok: true, paymentId, confirmationUrl, expiresAt: null };
    } catch (error) {
      if (error instanceof McpUnauthorized) return { ok: false, message: DISCONNECTED };
      if (error instanceof McpCallFailed && error.message !== 'mcp call failed') {
        return { ok: false, message: error.message };
      }
      return { ok: false, message: PAYMENT_FAILED };
    }
  }

  async getPayment(businessId: string, paymentId: string): Promise<PaymentSnapshot> {
    try {
      const data = await this.tools.execute(businessId, 'get_payment', { id: paymentId });
      return { status: paymentStatus(data.status), checkedAt: new Date().toISOString() };
    } catch (error) {
      throw new PaymentLookupFailed(error instanceof McpUnauthorized);
    }
  }

  async listRefunds(businessId: string, paymentId: string): Promise<ObservedRefund[]> {
    try {
      const data = await this.tools.execute(businessId, 'get_refunds_list', {
        payment_id: paymentId,
        limit: 100,
      });
      return readRefunds(data.items);
    } catch (error) {
      throw new PaymentLookupFailed(error instanceof McpUnauthorized);
    }
  }
}

function paymentStatus(value: unknown): PaymentSnapshot['status'] {
  if (value === 'succeeded' || value === 'canceled') return value;
  return 'pending';
}

function readRefunds(value: unknown): ObservedRefund[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    const id = typeof row.id === 'string' ? row.id : '';
    const status = typeof row.status === 'string' ? row.status : '';
    const amount = row.amount;
    const raw = amount && typeof amount === 'object'
      ? (amount as Record<string, unknown>).value
      : undefined;
    if (!id || !status || typeof raw !== 'string') return [];
    return [{ id, status, amount: raw }];
  });
}

import { DeliveryFailure, InvoiceStatus } from '../../bot/contract';
import { CatalogMatch } from '../contract';
import { QuoteLine } from '../domain/quote';

export interface StoredInvoice {
  id: string;
  businessId: string;
  dialogId: string;
  status: InvoiceStatus;
  description: string;
  discount: string;
  subtotal: string;
  amount: string;
  receiptContact: string;
  replacesInvoiceId: string | null;
  idempotencyKey: string;
  paymentId: string | null;
  confirmationUrl: string | null;
  expiresAt: string | null;
  checkedAt: string | null;
  stale: boolean;
  deliveryFailure: DeliveryFailure | null;
  doublePaid: boolean;
  paymentError: string | null;
  refundedAmount: string;
  lines: QuoteLine[];
  createdAt: string;
}

export interface StoredRefund {
  id: string;
  businessId: string;
  invoiceId: string;
  full: boolean;
  reason: string;
  amount: string;
  status: 'draft' | 'confirmed' | 'failed';
  idempotencyKey: string;
  refundId: string | null;
  error: string | null;
  lines: QuoteLine[];
}

export interface StoredAgentMessage {
  id: string;
  role: 'entrepreneur' | 'agent';
  text: string;
  createdAt: string;
}

export interface StoredSession {
  id: string;
  businessId: string;
  dialogId: string;
  mode: 'new' | 'replace' | null;
  replacesInvoiceId: string | null;
  selectedMessageIds: string[];
  messages: StoredAgentMessage[];
  matches: CatalogMatch[];
  clientQuestion: string | null;
  discountHint: string | null;
  pendingChoice: boolean;
  notices: string[];
  refundId: string | null;
}

export interface InvoiceStore {
  listByDialog(businessId: string, dialogId: string): Promise<StoredInvoice[]>;
  listByBusiness(businessId: string): Promise<StoredInvoice[]>;
  findInvoice(businessId: string, invoiceId: string): Promise<StoredInvoice | null>;
  saveInvoice(invoice: StoredInvoice): Promise<void>;
  markDraftsStale(businessId: string, dialogId: string): Promise<void>;
  saveIssuedLines(invoice: StoredInvoice): Promise<void>;
  findRefund(businessId: string, refundId: string): Promise<StoredRefund | null>;
  saveRefund(refund: StoredRefund): Promise<void>;
  findSession(businessId: string, dialogId: string): Promise<StoredSession | null>;
  saveSession(session: StoredSession): Promise<void>;
}

export const INVOICE_STORE = Symbol('INVOICE_STORE');

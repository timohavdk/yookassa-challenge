import { DialogInvoiceView } from '../../bot/contract';
import {
  InvoiceDraftView,
  InvoiceLineView,
  LINK_TTL_NOTICE,
  RefundDraftView,
} from '../contract';
import { StoredInvoice, StoredRefund, StoredSession } from './invoice-repository';
import { QuoteLine, formatMoney, lineKopecks } from '../domain/quote';

export function presentInvoice(invoice: StoredInvoice): DialogInvoiceView {
  return {
    id: invoice.id,
    dialogId: invoice.dialogId,
    description: invoice.description,
    amount: invoice.amount,
    status: invoice.status,
    createdAt: invoice.createdAt,
    checkedAt: invoice.checkedAt,
    expiresAt: invoice.expiresAt,
    confirmationUrl: invoice.confirmationUrl,
    deliveryFailure: invoice.deliveryFailure,
    doublePaid: invoice.doublePaid,
    stale: invoice.stale,
    replacesInvoiceId: invoice.replacesInvoiceId,
  };
}

export function presentLines(lines: QuoteLine[]): InvoiceLineView[] {
  return lines.map((line) => ({
    ...line,
    amount: formatMoney(lineKopecks(line.price, line.quantity) ?? 0),
  }));
}

export function presentDraft(
  invoice: StoredInvoice,
  session: StoredSession | null,
  receiptRequired: boolean,
): InvoiceDraftView {
  return {
    id: invoice.id,
    dialogId: invoice.dialogId,
    status: 'draft',
    stale: invoice.stale,
    replacesInvoiceId: invoice.replacesInvoiceId,
    lines: presentLines(invoice.lines),
    discount: invoice.discount,
    discountHint: session?.discountHint ?? null,
    subtotal: invoice.subtotal,
    amount: invoice.amount,
    description: invoice.description,
    receiptContact: invoice.receiptContact,
    receiptRequired,
    linkTtlNotice: LINK_TTL_NOTICE,
    idempotencyKey: invoice.idempotencyKey,
    paymentError: invoice.paymentError,
  };
}

export function presentRefund(refund: StoredRefund): RefundDraftView {
  return {
    id: refund.id,
    invoiceId: refund.invoiceId,
    full: refund.full,
    reason: refund.reason,
    amount: refund.amount,
    lines: presentLines(refund.lines),
    status: refund.status,
    error: refund.error,
  };
}

export function invoiceClientText(invoice: StoredInvoice, replaced: boolean): string {
  const lines = presentLines(invoice.lines)
    .map((line) => `${line.name} × ${line.quantity} — ${line.amount} ₽`)
    .join('\n');
  const previous = replaced ? 'Предыдущая ссылка на оплату неактуальна.\n' : '';
  return `${previous}Счёт на ${invoice.amount} ₽\n${invoice.description}\n${lines}\nИтого: ${invoice.amount} ₽`;
}

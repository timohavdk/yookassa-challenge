import { InvoiceStatus } from '../../bot/contract';
import {
  AGENT_READY_TEXT,
  CANCELED_HINT,
  CatalogMatch,
  DOUBLE_PAID_TEXT,
  DRAFT_READY_TEXT,
  CLARIFY_TEXT,
  EMPTY_CATALOG_NOTICE,
  INVOICE_STATUS_LABELS,
  MANUAL_HINT,
  NOT_IN_CATALOG_TEXT,
  NO_INVOICES_TEXT,
  RECEIPT_NOTE,
  RECEIPT_QUESTION,
  REFUND_FULL_TEXT,
  REFUND_ONLY_PAID,
  REFUND_PARTIAL_TEXT,
  REMOVE_MISS_TEXT,
  UNPAID_CHOICE_TEXT,
  askQuantity,
  removedText,
} from '../contract';
import { OrderCommand, localIntent, resolveIntent, selectOrder } from './order-intent';
import { discountHint, isReceiptContact } from './quote';
import { CatalogRow, fold } from './search-catalog';

export interface PlanInvoice {
  id: string;
  description: string;
  amount: string;
  status: InvoiceStatus;
  checkedAt: string | null;
  doublePaid: boolean;
  lines: { name: string }[];
}

export interface PlanInput {
  entrepreneurText: string;
  clientText: string;
  catalog: CatalogRow[];
  /** Если задан, это результат поиска агента или бэкенда. Иначе ищем по каталогу здесь. */
  found?: CatalogMatch[];
  invoices: PlanInvoice[];
  mode: 'new' | 'replace' | null;
  receiptRequired: boolean;
  receiptContact: string;
  businessDescription: string;
  notices: string[];
  draftLineNames: string[];
  /** Разбор модели. Если его нет, команда читается из реплики предпринимателя. */
  command?: OrderCommand | null;
}

export interface PlanLine {
  catalogItemId: string;
  quantity: string;
}

export interface PlanRefund {
  invoiceId: string;
  full: boolean;
  names: string[];
  reason: string;
}

export interface Plan {
  reply: string;
  clientQuestion: string | null;
  discountHint: string | null;
  matches: CatalogMatch[];
  pendingChoice: boolean;
  mode: 'new' | 'replace' | null;
  replacesInvoiceId: string | null;
  createDraft: PlanLine[] | null;
  removeNames: string[];
  refund: PlanRefund | null;
}

export function planDialog(input: PlanInput): Plan {
  const folded = fold(input.entrepreneurText);
  const hint = discountHint(input.businessDescription);
  const pending = input.invoices.find((invoice) => invoice.status === 'pending') ?? null;
  const mode = resolveMode(folded, input.mode, pending?.id ?? null);
  const intent = resolveIntent(input.entrepreneurText, input.catalog, input.command ?? null);

  if (intent === 'refund') return refundPlan(input, folded, hint);
  if (intent === 'payment') {
    return plan({ reply: paymentReply(input.invoices), discountHint: hint });
  }
  if (intent === 'remove') return removalPlan(input, folded, hint);
  if (intent === 'build' || intent === 'issue' || intent === 'replace' || intent === 'new' || mode.explicit) {
    if (intent === 'issue' && pending && !mode.resolved) {
      return plan({ reply: UNPAID_CHOICE_TEXT, pendingChoice: true, discountHint: hint });
    }
    return invoicePlan(input, mode, hint);
  }
  return plan({ reply: CLARIFY_TEXT, discountHint: hint });
}

export function openingText(invoices: PlanInvoice[], notices: string[]): { text: string; pendingChoice: boolean } {
  const pending = invoices.some((invoice) => invoice.status === 'pending');
  const lines = [...notices];
  if (pending) lines.push(UNPAID_CHOICE_TEXT);
  if (invoices.some((invoice) => invoice.doublePaid)) lines.push(DOUBLE_PAID_TEXT);
  if (invoices.some((invoice) => invoice.status === 'canceled')) lines.push(CANCELED_HINT);
  if (invoices.length > 1) {
    lines.push('Счета по клиенту:');
    lines.push(...invoices.map((invoice) => invoiceStatusLine(invoice)));
  }
  if (!lines.length) lines.push(AGENT_READY_TEXT);
  return { text: lines.join('\n'), pendingChoice: pending };
}

function invoicePlan(
  input: PlanInput,
  mode: ResolvedMode,
  hint: string | null,
): Plan {
  const catalogEmpty = input.catalog.length === 0 || input.notices.includes(EMPTY_CATALOG_NOTICE);
  if (catalogEmpty) {
    return plan({
      reply: `${EMPTY_CATALOG_NOTICE} ${MANUAL_HINT}`,
      discountHint: hint,
      mode: mode.mode,
      replacesInvoiceId: mode.replacesInvoiceId,
      createDraft: [],
    });
  }

  const commanded = localIntent(input.entrepreneurText, input.catalog) === 'clarify'
    ? input.command?.items ?? []
    : [];
  const selected = selectOrder(input.catalog, input.clientText, input.entrepreneurText, commanded);
  const matches = selected.matches;
  const quantities = selected.quantities;
  if (!matches.length) {
    return plan({
      reply: NOT_IN_CATALOG_TEXT,
      discountHint: hint,
      mode: mode.mode,
      replacesInvoiceId: mode.replacesInvoiceId,
      createDraft: [],
    });
  }

  const missing = matches.filter((item) => !quantities.get(item.id));
  if (missing.length) {
    const names = missing.map((item) => item.name).join(', ');
    return plan({
      reply: askQuantity(names),
      clientQuestion: `Подскажите, пожалуйста, количество: ${names}.`,
      matches,
      discountHint: hint,
      mode: mode.mode,
      replacesInvoiceId: mode.replacesInvoiceId,
    });
  }

  const needsReceipt = input.receiptRequired && !isReceiptContact(input.receiptContact);
  return plan({
    reply: needsReceipt ? `${DRAFT_READY_TEXT}\n${RECEIPT_NOTE}` : DRAFT_READY_TEXT,
    clientQuestion: needsReceipt ? RECEIPT_QUESTION : null,
    matches,
    discountHint: hint,
    mode: mode.mode,
    replacesInvoiceId: mode.replacesInvoiceId,
    createDraft: matches.map((item) => ({
      catalogItemId: item.id,
      quantity: quantities.get(item.id) as string,
    })),
  });
}

function removalPlan(input: PlanInput, folded: string, hint: string | null): Plan {
  const names = input.draftLineNames.filter((name) => folded.includes(fold(name)));
  return plan({
    reply: names.length ? removedText(names.join(', ')) : REMOVE_MISS_TEXT,
    removeNames: names,
    discountHint: hint,
  });
}

function refundPlan(input: PlanInput, folded: string, hint: string | null): Plan {
  const payable = input.invoices.filter((invoice) => (
    invoice.status === 'paid' || invoice.status === 'partially_refunded'
  ));
  if (!payable.length) return plan({ reply: REFUND_ONLY_PAID, discountHint: hint });
  const named = payable.find((invoice) => invoice.description && folded.includes(fold(invoice.description)));
  const target = named ?? payable[payable.length - 1];
  if (!target) return plan({ reply: REFUND_ONLY_PAID, discountHint: hint });
  const names = target.lines.map((line) => line.name).filter((name) => mentions(folded, name));
  const partial = names.length > 0 && !folded.includes('полн');
  return plan({
    reply: partial ? REFUND_PARTIAL_TEXT : REFUND_FULL_TEXT,
    discountHint: hint,
    refund: {
      invoiceId: target.id,
      full: !partial,
      names: partial ? names : [],
      reason: 'Возврат по просьбе предпринимателя',
    },
  });
}

function paymentReply(invoices: PlanInvoice[]): string {
  if (!invoices.length) return NO_INVOICES_TEXT;
  return invoices.map((invoice) => {
    const extra = invoice.doublePaid ? ` ${DOUBLE_PAID_TEXT}` : '';
    const again = invoice.status === 'canceled' ? ` ${CANCELED_HINT}` : '';
    return `${invoiceStatusLine(invoice)}${extra}${again}`;
  }).join('\n');
}

function invoiceStatusLine(invoice: PlanInvoice): string {
  const when = invoice.checkedAt ? `, проверено ${invoice.checkedAt}` : '';
  return `${invoice.description}: ${INVOICE_STATUS_LABELS[invoice.status]} ${invoice.amount}${when}`;
}

function asksPayment(folded: string): boolean {
  return folded.includes('оплат');
}

function wantsRefund(folded: string): boolean {
  return folded.includes('возврат');
}

function wantsRemoval(folded: string): boolean {
  return folded.includes('убер') || folded.includes('удал');
}

function mentions(folded: string, name: string): boolean {
  const token = fold(name);
  if (!token) return false;
  if (folded.includes(token)) return true;
  const stem = token.slice(0, 6);
  return stem.length >= 4 && folded.includes(stem);
}

function wantsInvoice(folded: string): boolean {
  return folded.includes('выстав') || folded.includes('пересоб') || folded.includes('собери счет') || folded.includes('собрать счет');
}

interface ResolvedMode {
  mode: 'new' | 'replace' | null;
  replacesInvoiceId: string | null;
  resolved: boolean;
  explicit: boolean;
}

function resolveMode(folded: string, current: 'new' | 'replace' | null, pendingId: string | null): ResolvedMode {
  if (folded.includes('замен') && pendingId) {
    return { mode: 'replace', replacesInvoiceId: pendingId, resolved: true, explicit: true };
  }
  if (folded.includes('новый')) {
    return { mode: 'new', replacesInvoiceId: null, resolved: true, explicit: true };
  }
  if (current === 'replace' && pendingId) {
    return { mode: 'replace', replacesInvoiceId: pendingId, resolved: true, explicit: false };
  }
  if (current === 'new') {
    return { mode: 'new', replacesInvoiceId: null, resolved: true, explicit: false };
  }
  return { mode: null, replacesInvoiceId: null, resolved: false, explicit: false };
}

function plan(partial: Partial<Plan> & { reply: string }): Plan {
  return {
    reply: partial.reply,
    clientQuestion: partial.clientQuestion ?? null,
    discountHint: partial.discountHint ?? null,
    matches: partial.matches ?? [],
    pendingChoice: partial.pendingChoice ?? false,
    mode: partial.mode ?? null,
    replacesInvoiceId: partial.replacesInvoiceId ?? null,
    createDraft: partial.createDraft ?? null,
    removeNames: partial.removeNames ?? [],
    refund: partial.refund ?? null,
  };
}

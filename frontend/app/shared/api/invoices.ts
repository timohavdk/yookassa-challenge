import { z } from 'zod'
import { apiFetch, parseResponse } from './client'
import {
  deliveryFailureSchema,
  dialogInvoiceViewSchema,
  invoiceStatusSchema,
  sendMessageResponseSchema,
} from './dialogs'

/** Зеркало backend/src/invoices/contract.ts. */

export const PAYMENT_DESCRIPTION_LIMIT = 128
export const LINK_TTL_NOTICE = 'Срок ссылки задаёт ЮKassa. Пока шлюз ЮKassa не подключён, после создания платежа показывается срок локальной заглушки: 1 час.'
export const YOOKASSA_REQUIRED_MESSAGE = 'Подключите ЮKassa, чтобы выставить счёт'
export const YOOKASSA_CONNECT_PATH = '/connect/yookassa'
export const PAYMENT_RECEIVED_TEMPLATE = 'Оплата получена. Спасибо!'
export const REFUND_NOTICE_TEMPLATE = 'Возврат оформлен. Деньги вернутся на карту, с которой была оплата.'
export const STALE_DRAFT_TEXT = 'Черновик мог устареть: клиент написал новое сообщение.'

const catalogTypeSchema = z.enum(['product', 'service'])
const vatRateSchema = z.enum([
  'none',
  '0',
  '5',
  '7',
  '10',
  '20',
  '22',
])

export const catalogMatchSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  type: catalogTypeSchema,
  price: z.string(),
  vatRate: vatRateSchema,
})

export const invoiceLineViewSchema = z.object({
  catalogItemId: z.string().nullable(),
  name: z.string(),
  description: z.string(),
  type: catalogTypeSchema,
  quantity: z.string(),
  price: z.string(),
  vatRate: vatRateSchema,
  manual: z.boolean(),
  amount: z.string(),
})

export const invoiceDraftViewSchema = z.object({
  id: z.string(),
  dialogId: z.string(),
  status: z.literal('draft'),
  stale: z.boolean(),
  replacesInvoiceId: z.string().nullable(),
  lines: z.array(invoiceLineViewSchema),
  discount: z.string(),
  discountHint: z.string().nullable(),
  subtotal: z.string(),
  amount: z.string(),
  description: z.string(),
  receiptContact: z.string(),
  receiptRequired: z.boolean(),
  linkTtlNotice: z.string(),
  idempotencyKey: z.string(),
  paymentError: z.string().nullable(),
})

export const agentMessageViewSchema = z.object({
  id: z.string(),
  role: z.enum(['entrepreneur', 'agent']),
  text: z.string(),
  createdAt: z.string(),
})

export const refundDraftViewSchema = z.object({
  id: z.string(),
  invoiceId: z.string(),
  full: z.boolean(),
  reason: z.string(),
  amount: z.string(),
  lines: z.array(invoiceLineViewSchema),
  status: z.enum(['draft', 'confirmed', 'failed']),
  error: z.string().nullable(),
})

export const agentSessionViewSchema = z.object({
  id: z.string(),
  dialogId: z.string(),
  messages: z.array(agentMessageViewSchema),
  draft: invoiceDraftViewSchema.nullable(),
  refund: refundDraftViewSchema.nullable(),
  invoices: z.array(dialogInvoiceViewSchema),
  notices: z.array(z.string()),
  clientQuestion: z.string().nullable(),
  discountHint: z.string().nullable(),
  pendingChoice: z.boolean(),
  matches: z.array(catalogMatchSchema),
})

export const confirmInvoiceResponseSchema = z.object({
  invoice: dialogInvoiceViewSchema,
  deliveryFailure: deliveryFailureSchema.nullable(),
  alreadyConfirmed: z.boolean(),
})

export const confirmRefundResponseSchema = z.object({
  invoice: dialogInvoiceViewSchema,
  refund: refundDraftViewSchema,
})

export const syncInvoicesResponseSchema = z.object({
  invoices: z.array(dialogInvoiceViewSchema),
})

export type CatalogMatch = z.infer<typeof catalogMatchSchema>
export type InvoiceLineView = z.infer<typeof invoiceLineViewSchema>
export type InvoiceDraftView = z.infer<typeof invoiceDraftViewSchema>
export type AgentSessionView = z.infer<typeof agentSessionViewSchema>
export type RefundDraftView = z.infer<typeof refundDraftViewSchema>
export type ConfirmInvoiceResponse = z.infer<typeof confirmInvoiceResponseSchema>

export async function openAgentSession(dialogId: string) {
  return parseResponse(agentSessionViewSchema, await apiFetch<unknown>(`/dialogs/${encodeURIComponent(dialogId)}/agent/session`, {
    method: 'POST',
  }))
}

export async function postAgentMessage(dialogId: string, text: string) {
  return parseResponse(agentSessionViewSchema, await apiFetch<unknown>(`/dialogs/${encodeURIComponent(dialogId)}/agent/messages`, {
    method: 'POST',
    body: { text },
  }))
}

export async function addAgentContext(dialogId: string, messageIds: string[]) {
  return parseResponse(agentSessionViewSchema, await apiFetch<unknown>(`/dialogs/${encodeURIComponent(dialogId)}/agent/context`, {
    method: 'POST',
    body: { messageIds },
  }))
}

export async function setAgentMode(dialogId: string, mode: 'new' | 'replace') {
  return parseResponse(agentSessionViewSchema, await apiFetch<unknown>(`/dialogs/${encodeURIComponent(dialogId)}/agent/mode`, {
    method: 'POST',
    body: { mode },
  }))
}

export async function updateInvoiceDraft(invoiceId: string, body: {
  lines: InvoiceLineView[]
  discount: string
  description: string
  receiptContact: string
}) {
  return parseResponse(invoiceDraftViewSchema, await apiFetch<unknown>(`/invoices/${encodeURIComponent(invoiceId)}`, {
    method: 'PATCH',
    body,
  }))
}

export async function confirmInvoice(invoiceId: string) {
  return parseResponse(confirmInvoiceResponseSchema, await apiFetch<unknown>(`/invoices/${encodeURIComponent(invoiceId)}/confirm`, {
    method: 'POST',
  }))
}

export async function syncInvoices() {
  return parseResponse(syncInvoicesResponseSchema, await apiFetch<unknown>('/invoices/sync', { method: 'POST' }))
}

export async function syncDialogInvoices(dialogId: string) {
  return parseResponse(syncInvoicesResponseSchema, await apiFetch<unknown>(`/dialogs/${encodeURIComponent(dialogId)}/invoices/sync`, {
    method: 'POST',
  }))
}

export async function syncInvoice(invoiceId: string) {
  return parseResponse(dialogInvoiceViewSchema, await apiFetch<unknown>(`/invoices/${encodeURIComponent(invoiceId)}/sync`, {
    method: 'POST',
  }))
}

export async function confirmRefund(refundId: string, reason: string) {
  return parseResponse(confirmRefundResponseSchema, await apiFetch<unknown>(`/refunds/${encodeURIComponent(refundId)}/confirm`, {
    method: 'POST',
    body: { reason },
  }))
}

export async function sendPaymentReceived(dialogId: string, text: string) {
  return parseResponse(sendMessageResponseSchema, await apiFetch<unknown>(`/dialogs/${encodeURIComponent(dialogId)}/templates/payment-received`, {
    method: 'POST',
    body: { text },
  }))
}

export async function sendRefundNotice(dialogId: string, text: string) {
  return parseResponse(sendMessageResponseSchema, await apiFetch<unknown>(`/dialogs/${encodeURIComponent(dialogId)}/templates/refund`, {
    method: 'POST',
    body: { text },
  }))
}

export { invoiceStatusSchema }

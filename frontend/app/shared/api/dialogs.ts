import { z } from 'zod'
import { apiFetch, parseResponse } from './client'

/** Зеркало раздела «Работа с клиентами из чат-бота» в backend/src/bot/contract.ts. */

export const TELEGRAM_TEXT_LIMIT = 4096
export const DIALOG_CHANGED_EVENT = 'dialog-changed'
export const DIALOG_EVENTS_PATH = '/dialogs/events'

export const DIALOG_NOT_FOUND_MESSAGE = 'Диалог не найден'
export const MESSAGE_EMPTY_MESSAGE = 'Напишите сообщение'

export const messageMediaSchema = z.enum([
  'photo',
  'voice',
  'file',
  'sticker',
  'other',
])
export const messageStatusSchema = z.enum([
  'received',
  'sending',
  'delivered',
  'failed',
])
export const messageDirectionSchema = z.enum(['in', 'out'])
export const deliveryFailureSchema = z.enum(['blocked', 'unavailable'])
export const invoiceStatusSchema = z.enum([
  'draft',
  'pending',
  'paid',
  'canceled',
  'replaced',
  'partially_refunded',
  'refunded',
])

export type MessageMedia = z.infer<typeof messageMediaSchema>
export type MessageStatus = z.infer<typeof messageStatusSchema>
export type MessageDirection = z.infer<typeof messageDirectionSchema>
export type DeliveryFailure = z.infer<typeof deliveryFailureSchema>
export type InvoiceStatus = z.infer<typeof invoiceStatusSchema>

export const MEDIA_PLACEHOLDERS: Record<MessageMedia, string> = {
  photo: '[Фото]',
  voice: '[Голосовое сообщение]',
  file: '[Файл]',
  sticker: '[Стикер]',
  other: '[Неподдерживаемое сообщение]',
}

export const DELIVERY_FAILURE_MESSAGES: Record<DeliveryFailure, string> = {
  blocked: 'Клиент заблокировал бота, доставка невозможна',
  unavailable: 'Telegram не принял сообщение, оно не доставлено',
}

export const dialogMessageViewSchema = z.object({
  id: z.string(),
  direction: messageDirectionSchema,
  text: z.string(),
  media: messageMediaSchema.nullable(),
  status: messageStatusSchema,
  failure: deliveryFailureSchema.nullable(),
  createdAt: z.string(),
})

export const dialogSummarySchema = z.object({
  id: z.string(),
  clientName: z.string(),
  clientUsername: z.string(),
  lastMessage: dialogMessageViewSchema.nullable(),
  lastMessageAt: z.string().nullable(),
  unreadCount: z.number().int().nonnegative(),
})

export const dialogInvoiceViewSchema = z.object({
  id: z.string(),
  dialogId: z.string().default(''),
  description: z.string(),
  amount: z.string(),
  status: invoiceStatusSchema,
  createdAt: z.string(),
  checkedAt: z.string().nullable().default(null),
  expiresAt: z.string().nullable().default(null),
  confirmationUrl: z.string().nullable().default(null),
  deliveryFailure: deliveryFailureSchema.nullable().default(null),
  doublePaid: z.boolean().default(false),
  stale: z.boolean().default(false),
  replacesInvoiceId: z.string().nullable().default(null),
})

export const dialogListResponseSchema = z.object({
  dialogs: z.array(dialogSummarySchema),
})

export const dialogViewSchema = z.object({
  dialog: dialogSummarySchema,
  messages: z.array(dialogMessageViewSchema),
  invoices: z.array(dialogInvoiceViewSchema),
})

export const sendMessageRequestSchema = z.object({
  text: z.string().trim().min(1, MESSAGE_EMPTY_MESSAGE),
})

export const sendMessageResponseSchema = z.object({
  dialog: dialogSummarySchema,
  messages: z.array(dialogMessageViewSchema),
})

export const dialogChangedEventSchema = z.object({
  dialogId: z.string(),
})

export type DialogMessageView = z.infer<typeof dialogMessageViewSchema>
export type DialogSummary = z.infer<typeof dialogSummarySchema>
export type DialogInvoiceView = z.infer<typeof dialogInvoiceViewSchema>
export type DialogListResponse = z.infer<typeof dialogListResponseSchema>
export type DialogView = z.infer<typeof dialogViewSchema>
export type SendMessageRequest = z.infer<typeof sendMessageRequestSchema>
export type SendMessageResponse = z.infer<typeof sendMessageResponseSchema>
export type DialogChangedEvent = z.infer<typeof dialogChangedEventSchema>

export async function fetchDialogs() {
  return parseResponse(dialogListResponseSchema, await apiFetch<unknown>('/dialogs'))
}

export async function fetchDialog(id: string) {
  return parseResponse(dialogViewSchema, await apiFetch<unknown>(`/dialogs/${encodeURIComponent(id)}`))
}

export async function markDialogRead(id: string) {
  return parseResponse(dialogSummarySchema, await apiFetch<unknown>(`/dialogs/${encodeURIComponent(id)}/read`, {
    method: 'POST',
  }))
}

export async function sendDialogMessage(id: string, body: SendMessageRequest) {
  return parseResponse(sendMessageResponseSchema, await apiFetch<unknown>(`/dialogs/${encodeURIComponent(id)}/messages`, {
    method: 'POST',
    body,
  }))
}

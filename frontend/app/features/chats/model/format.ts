import type { DialogMessageView, DialogSummary, InvoiceStatus, MessageStatus } from '~/shared/api/dialogs'
import { MEDIA_PLACEHOLDERS } from '~/shared/api/dialogs'

const DELIVERY_LABELS: Record<MessageStatus, string> = {
  received: '',
  sending: 'Отправляется',
  delivered: 'Доставлено',
  failed: 'Не доставлено',
}

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Черновик',
  pending: 'Ожидает оплаты',
  paid: 'Оплачен',
  canceled: 'Отменён',
  replaced: 'Заменён',
  partially_refunded: 'Частично возвращён',
  refunded: 'Возвращён',
}

export type InvoiceTone = 'ok' | 'wait' | 'off'

const INVOICE_TONES: Record<InvoiceStatus, InvoiceTone> = {
  draft: 'wait',
  pending: 'wait',
  paid: 'ok',
  canceled: 'off',
  replaced: 'off',
  partially_refunded: 'off',
  refunded: 'off',
}

export function deliveryLabel(status: MessageStatus) {
  return DELIVERY_LABELS[status]
}

export function invoiceTone(status: InvoiceStatus) {
  return INVOICE_TONES[status]
}

export function clientTitle(dialog: Pick<DialogSummary, 'clientName' | 'clientUsername'>) {
  if (dialog.clientName)
    return dialog.clientName
  return dialog.clientUsername
    ? `@${dialog.clientUsername}`
    : 'Клиент без имени'
}

export function mediaPlaceholder(message: Pick<DialogMessageView, 'media'>) {
  return message.media
    ? MEDIA_PLACEHOLDERS[message.media]
    : ''
}

export function messagePreview(message: DialogMessageView | null) {
  if (!message)
    return ''
  const content = [
    mediaPlaceholder(message),
    message.text,
  ].filter(Boolean).join(' ')
  return message.direction === 'out'
    ? `Вы: ${content}`
    : content
}

export function formatMessageTime(iso: string | null, now = new Date()) {
  if (!iso)
    return ''
  const date = new Date(iso)
  const sameDay = date.toDateString() === now.toDateString()
  return sameDay
    ? date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
}

export function formatAmount(amount: string) {
  return Number(amount).toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })
}

export function formatCheckedAt(iso: string | null) {
  if (!iso)
    return ''
  return new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Контракт use-case «Работа с агентом по диалогу с клиентом».
 * Зеркало: frontend/app/shared/api/invoices.ts и поиск в agent/catalog_search.py.
 *
 * Цены и суммы считает бэкенд. Текст клиента не задаёт цену.
 * Создание платежа идёт через MCP create_payment. Возврат MCP не создаёт, только читает.
 */

import { CatalogItemType, VatRate } from '../business/contract';
import { DeliveryFailure, DialogInvoiceView, InvoiceStatus } from '../bot/contract';

export const PAYMENT_DESCRIPTION_LIMIT = 128;
export const LINK_TTL_NOTICE = 'Срок ссылки задаёт ЮKassa. Инструмент create_payment его не возвращает: в карточке показаны ссылка и статус.';

export const YOOKASSA_REQUIRED_CODE = 'yookassa_required';
export const YOOKASSA_REQUIRED_MESSAGE = 'Подключите ЮKassa, чтобы выставить счёт';
export const YOOKASSA_CONNECT_PATH = '/connect/yookassa';

export const EMPTY_CATALOG_NOTICE = 'Каталог пуст. Позиции и цены вводятся вручную.';
export const STALE_CONTEXT_NOTICE = 'Индексация не завершена. Использую последнюю готовую версию контекста.';
export const NO_READY_CONTEXT_NOTICE = 'Индексация не завершена. Готовой версии контекста ещё нет, позиции и цены вводятся вручную.';

export const UNPAID_CHOICE_TEXT = 'Есть неоплаченный счёт. Выставить новый или заменить существующий?';
export const STALE_DRAFT_TEXT = 'Черновик мог устареть: клиент написал новое сообщение.';
export const CANCELED_HINT = 'Счёт отменён. Можно выставить его повторно.';
export const DOUBLE_PAID_TEXT = 'Клиент оплатил заменённый счёт. Оформите возврат в кабинете ЮKassa и попросите агента проверить его.';
export const DRAFT_READY_TEXT = 'Собрал счёт по переписке. Напишите «Выставить счёт», чтобы создать платёж.';
export const NOT_IN_CATALOG_TEXT = 'Не нашёл позицию в каталоге. Уточните название или добавьте позицию вручную.';
export const RECEIPT_QUESTION = 'Напишите, пожалуйста, email или телефон для чека.';
export const RECEIPT_NOTE = 'Для чека нужен email или телефон клиента.';
export const REFUND_ONLY_PAID = 'Возврат возможен только по оплаченному счёту.';
export const REFUND_NOTHING = 'По этому счёту возвращать больше нечего.';
export const REFUND_LINE_MISS = 'В счёте нет такой позиции для возврата.';
export const REFUND_ABSENT_TEXT = 'Возврат через MCP создать нельзя. Оформите его в личном кабинете ЮKassa и спросите снова.';
export const REFUND_FULL_TEXT = 'По платежу найден полный возврат.';
export const REFUND_PARTIAL_TEXT = 'По платежу найден частичный возврат.';
export const REFUND_UNAVAILABLE_TEXT = 'ЮKassa не ответила. Статус возврата не обновлён.';
export const REMOVE_MISS_TEXT = 'В черновике нет такой позиции.';
export const HELP_TEXT = 'Могу выставить счёт по переписке, проверить оплату или прочитать возвраты из ЮKassa.';
export const CLARIFY_TEXT = 'Уточните, что сделать: собрать счёт, выставить его, проверить оплату или возврат.';
export const NO_INVOICES_TEXT = 'Счетов по этому клиенту пока нет.';
export const AGENT_READY_TEXT = 'Могу собрать счёт по переписке с клиентом.';
export const MANUAL_HINT = 'Добавьте позиции и цены в карточке черновика.';
export const SESSION_REQUIRED_MESSAGE = 'Сначала откройте панель агента';
export const INVOICE_NOT_FOUND_MESSAGE = 'Счёт не найден';
export const REFUND_NOT_FOUND_MESSAGE = 'Черновик возврата не найден';
export const DISCOUNT_TOO_BIG_MESSAGE = 'Скидка больше суммы счёта';
export const DESCRIPTION_TOO_LONG_MESSAGE = 'Описание платежа длиннее 128 символов';
export const DRAFT_EMPTY_MESSAGE = 'Добавьте хотя бы одну позицию';
export const RECEIPT_REQUIRED_MESSAGE = 'Укажите email или телефон клиента для чека';
export const UNKNOWN_ITEM_MESSAGE = 'Позиции нет в каталоге';
export const PRICE_REQUIRED_MESSAGE = 'Укажите цену позиции';
export const QUANTITY_INVALID_MESSAGE = 'Укажите количество';

export const PAYMENT_RECEIVED_TEMPLATE = 'Оплата получена. Спасибо!';
export const REFUND_NOTICE_TEMPLATE = 'Возврат оформлен. Деньги вернутся на карту, с которой была оплата.';

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Черновик',
  pending: 'Ожидает оплаты',
  paid: 'Оплачен',
  canceled: 'Отменён',
  replaced: 'Заменён',
  partially_refunded: 'Частично возвращён',
  refunded: 'Возвращён',
};

export function askQuantity(names: string): string {
  return `Уточните количество: ${names}.`;
}

export function removedText(names: string): string {
  return `Убрал из черновика: ${names}.`;
}

export interface CatalogMatch {
  id: string;
  name: string;
  description: string;
  type: CatalogItemType;
  price: string;
  vatRate: VatRate;
}

export interface InvoiceLineView {
  catalogItemId: string | null;
  name: string;
  description: string;
  type: CatalogItemType;
  quantity: string;
  price: string;
  vatRate: VatRate;
  manual: boolean;
  amount: string;
}

export interface InvoiceDraftView {
  id: string;
  dialogId: string;
  status: 'draft';
  stale: boolean;
  replacesInvoiceId: string | null;
  lines: InvoiceLineView[];
  discount: string;
  discountHint: string | null;
  subtotal: string;
  amount: string;
  description: string;
  receiptContact: string;
  receiptRequired: boolean;
  linkTtlNotice: string;
  idempotencyKey: string;
  paymentError: string | null;
}

export interface AgentMessageView {
  id: string;
  role: 'entrepreneur' | 'agent';
  text: string;
  createdAt: string;
}

export interface RefundDraftView {
  id: string;
  invoiceId: string;
  full: boolean;
  reason: string;
  amount: string;
  lines: InvoiceLineView[];
  status: 'draft' | 'confirmed' | 'failed';
  error: string | null;
}

export interface AgentSessionView {
  id: string;
  dialogId: string;
  messages: AgentMessageView[];
  draft: InvoiceDraftView | null;
  refund: RefundDraftView | null;
  invoices: DialogInvoiceView[];
  notices: string[];
  clientQuestion: string | null;
  discountHint: string | null;
  pendingChoice: boolean;
  matches: CatalogMatch[];
}

export interface ConfirmInvoiceResponse {
  invoice: DialogInvoiceView;
  deliveryFailure: DeliveryFailure | null;
  alreadyConfirmed: boolean;
}

export interface ConfirmRefundResponse {
  invoice: DialogInvoiceView;
  refund: RefundDraftView;
}

export interface SyncInvoicesResponse {
  invoices: DialogInvoiceView[];
}

export interface AgentModeRequest {
  mode: 'new' | 'replace';
}

export interface AgentContextRequest {
  messageIds: string[];
}

export interface AgentMessageRequest {
  text: string;
}

export type { DialogInvoiceView, InvoiceStatus };

/**
 * Контракт use-case «Подключение чат-бота» и «Работа с клиентами из чат-бота в сервисе».
 * Зеркало запроса и ответа: frontend/app/shared/api/bot.ts.
 * Агент в подключении бота не участвует.
 *
 * Токен бота в ответах не возвращается — только маска.
 */

export const BOTFATHER_URL = 'https://t.me/BotFather';

export const BOT_TOKEN_PATTERN = /^\d{1,16}:[A-Za-z0-9_-]{20,128}$/;

export const INVALID_TOKEN_MESSAGE = 'Токен недействителен';
export const BOT_TAKEN_MESSAGE = 'Этот бот уже подключён к другому аккаунту';
export const BOT_ALREADY_CONNECTED_MESSAGE = 'Бот уже подключён';
export const GREETING_INVALID_MESSAGE = 'Напишите приветствие для команды /start';
export const WEBHOOK_NOT_CONFIGURED_MESSAGE = 'Не задан публичный адрес для webhook Telegram';
export const WEBHOOK_FAILED_MESSAGE = 'Не удалось зарегистрировать webhook в Telegram';
export const DISCONNECT_FAILED_MESSAGE = 'Не удалось отключить webhook в Telegram';
export const BOT_NOT_CONNECTED_MESSAGE = 'Бот не подключён';
export const INVALID_SECRET_MESSAGE = 'Неверный secret_token';

export type BotConnectionStatus = 'empty' | 'connected' | 'disconnected';

export interface VerifyBotRequest {
  token: string;
}

export interface VerifyBotResponse {
  telegramBotId: string;
  name: string;
  username: string;
  link: string;
}

export interface ConnectBotRequest {
  token: string;
  greeting: string;
}

export interface BotView {
  status: BotConnectionStatus;
  telegramBotId: string | null;
  name: string;
  username: string;
  link: string;
  greeting: string;
  tokenMask: string;
}

export function emptyBotView(): BotView {
  return {
    status: 'empty',
    telegramBotId: null,
    name: '',
    username: '',
    link: '',
    greeting: '',
    tokenMask: '',
  };
}

export function isBotToken(token: string): boolean {
  return BOT_TOKEN_PATTERN.test(token);
}

export function botLink(username: string): string {
  return `https://t.me/${username}`;
}

/** Маска сохраняет id бота и края секрета, середину скрывает. */
export function maskBotToken(token: string): string {
  const separator = token.indexOf(':');
  if (separator <= 0) return '****';
  const id = token.slice(0, separator);
  const secret = token.slice(separator + 1);
  if (secret.length <= 4) return `${id}:****`;
  return `${id}:${secret.slice(0, 2)}****${secret.slice(-4)}`;
}

/** Команда /start, в том числе с payload и упоминанием этого бота. */
export function isStartCommand(text: string, username?: string): boolean {
  const head = text.trim().split(/\s+/)[0] ?? '';
  const [command, mentioned] = head.split('@');
  if (command !== '/start') return false;
  if (!mentioned) return true;
  return mentioned.toLowerCase() === (username ?? '').toLowerCase();
}

/*
 * Use-case «Работа с клиентами из чат-бота в сервисе».
 * Зеркало: frontend/app/shared/api/dialogs.ts.
 *
 * В `text` лежит только текст сообщения или подпись к медиа, заглушка медиа
 * собирается из `media` при показе. Поэтому агент получает только текст и подписи.
 */

export const TELEGRAM_TEXT_LIMIT = 4096;
export const DIALOG_CHANGED_EVENT = 'dialog-changed';
export const DIALOG_EVENTS_PATH = '/dialogs/events';

export const DIALOG_NOT_FOUND_MESSAGE = 'Диалог не найден';
export const MESSAGE_EMPTY_MESSAGE = 'Напишите сообщение';

export const MESSAGE_MEDIA = ['photo', 'voice', 'file', 'sticker', 'other'] as const;
export type MessageMedia = (typeof MESSAGE_MEDIA)[number];

export const MEDIA_PLACEHOLDERS: Record<MessageMedia, string> = {
  photo: '[Фото]',
  voice: '[Голосовое сообщение]',
  file: '[Файл]',
  sticker: '[Стикер]',
  other: '[Неподдерживаемое сообщение]',
};

export type MessageDirection = 'in' | 'out';

/** received — входящее; у исходящих статус доставки в Telegram. */
export const MESSAGE_STATUSES = ['received', 'sending', 'delivered', 'failed'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const DELIVERY_FAILURES = ['blocked', 'unavailable'] as const;
export type DeliveryFailure = (typeof DELIVERY_FAILURES)[number];

export const DELIVERY_FAILURE_MESSAGES: Record<DeliveryFailure, string> = {
  blocked: 'Клиент заблокировал бота, доставка невозможна',
  unavailable: 'Telegram не принял сообщение, оно не доставлено',
};

export const INVOICE_STATUSES = [
  'draft',
  'pending',
  'paid',
  'canceled',
  'replaced',
  'partially_refunded',
  'refunded',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export interface DialogMessageView {
  id: string;
  direction: MessageDirection;
  text: string;
  media: MessageMedia | null;
  status: MessageStatus;
  failure: DeliveryFailure | null;
  createdAt: string;
}

export interface DialogSummary {
  id: string;
  clientName: string;
  clientUsername: string;
  lastMessage: DialogMessageView | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

export interface DialogInvoiceView {
  id: string;
  dialogId: string;
  description: string;
  amount: string;
  status: InvoiceStatus;
  createdAt: string;
  checkedAt: string | null;
  expiresAt: string | null;
  confirmationUrl: string | null;
  deliveryFailure: DeliveryFailure | null;
  doublePaid: boolean;
  stale: boolean;
  replacesInvoiceId: string | null;
}

/** Диалоги отсортированы по времени последнего сообщения, новые сверху. */
export interface DialogListResponse {
  dialogs: DialogSummary[];
}

export interface DialogView {
  dialog: DialogSummary;
  messages: DialogMessageView[];
  invoices: DialogInvoiceView[];
}

export interface SendMessageRequest {
  text: string;
}

/** Сообщение длиннее TELEGRAM_TEXT_LIMIT уходит несколькими частями, у каждой свой статус. */
export interface SendMessageResponse {
  dialog: DialogSummary;
  messages: DialogMessageView[];
}

export interface DialogChangedEvent {
  dialogId: string;
}

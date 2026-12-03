/**
 * Контракт use-case «Подключение чат-бота».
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

export interface TelegramIdentity {
  id: string;
  name: string;
  username: string;
}

export interface WebhookRegistration {
  url: string;
  secretToken: string;
}

export interface TelegramClient {
  getMe(token: string): Promise<TelegramIdentity | null>;
  setWebhook(token: string, webhook: WebhookRegistration): Promise<void>;
  deleteWebhook(token: string): Promise<void>;
  sendMessage(
    token: string,
    chatId: string,
    text: string,
    button?: { text: string; url: string },
  ): Promise<void>;
}

export const TELEGRAM_CLIENT = Symbol('TELEGRAM_CLIENT');

export class TelegramCallFailed extends Error {
  constructor(readonly method: string) {
    super(`Telegram ${method} failed`);
    this.name = 'TelegramCallFailed';
  }
}

export class TelegramUnauthorized extends Error {
  constructor() {
    super('Telegram rejected the bot token');
    this.name = 'TelegramUnauthorized';
  }
}

/** 403 от Bot API: клиент заблокировал бота или удалил аккаунт. */
export class TelegramChatForbidden extends Error {
  constructor() {
    super('Telegram refused to deliver to this chat');
    this.name = 'TelegramChatForbidden';
  }
}

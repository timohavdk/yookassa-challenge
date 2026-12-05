import { isBotToken } from '../contract';
import {
  TelegramCallFailed,
  TelegramChatForbidden,
  TelegramClient,
  TelegramIdentity,
  TelegramUnauthorized,
  WebhookRegistration,
} from '../application/telegram-client';

const TELEGRAM_TIMEOUT_MS = 10_000;

interface TelegramPayload {
  ok?: boolean;
  error_code?: number;
  result?: unknown;
}

/** Клиент Bot API. Токен не попадает в текст ошибок. */
export class HttpTelegramClient implements TelegramClient {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async getMe(token: string): Promise<TelegramIdentity | null> {
    if (!isBotToken(token)) return null;
    try {
      const payload = await this.call(token, 'getMe', {});
      return readIdentity(payload.result);
    } catch (error) {
      if (error instanceof TelegramUnauthorized) return null;
      throw error;
    }
  }

  async setWebhook(token: string, webhook: WebhookRegistration): Promise<void> {
    await this.call(token, 'setWebhook', {
      url: webhook.url,
      secret_token: webhook.secretToken,
      allowed_updates: ['message'],
      drop_pending_updates: false,
    });
  }

  async deleteWebhook(token: string): Promise<void> {
    await this.call(token, 'deleteWebhook', { drop_pending_updates: false });
  }

  async sendMessage(
    token: string,
    chatId: string,
    text: string,
    button?: { text: string; url: string },
  ): Promise<void> {
    const replyMarkup = button
      ? { inline_keyboard: [[{ text: button.text, url: button.url }]] }
      : undefined;
    await this.call(token, 'sendMessage', {
      chat_id: chatId,
      text,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  }

  private async call(token: string, method: string, body: Record<string, unknown>): Promise<TelegramPayload> {
    if (!isBotToken(token)) {
      throw new TelegramUnauthorized();
    }
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'manual',
        signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
      });
    } catch {
      throw new TelegramCallFailed(method);
    }
    if (response.status >= 300 && response.status < 400) {
      throw new TelegramCallFailed(method);
    }
    let payload: TelegramPayload;
    try {
      payload = (await response.json()) as TelegramPayload;
    } catch {
      throw new TelegramCallFailed(method);
    }
    if (payload.ok === true) return payload;
    if (payload.error_code === 401 || response.status === 401 || response.status === 404) {
      throw new TelegramUnauthorized();
    }
    if (payload.error_code === 403) {
      throw new TelegramChatForbidden();
    }
    throw new TelegramCallFailed(method);
  }
}

function readIdentity(result: unknown): TelegramIdentity {
  if (typeof result !== 'object' || result === null) {
    throw new TelegramCallFailed('getMe');
  }
  const record = result as Record<string, unknown>;
  if (typeof record.id !== 'number' || typeof record.username !== 'string' || !record.username) {
    throw new TelegramCallFailed('getMe');
  }
  const name = typeof record.first_name === 'string' && record.first_name
    ? record.first_name
    : record.username;
  return { id: String(record.id), name, username: record.username };
}

import { randomUUID } from 'crypto';
import { BotRepository, StoredBot } from '../src/bot/application/bot-repository';
import {
  DialogRepository,
  DialogWithLastMessage,
  StoredDialog,
  StoredDialogMessage,
  UpsertDialogInput,
} from '../src/bot/application/dialog-repository';
import {
  TelegramCallFailed,
  TelegramChatForbidden,
  TelegramClient,
  TelegramIdentity,
  WebhookRegistration,
} from '../src/bot/application/telegram-client';
import { DeliveryFailure, MessageStatus } from '../src/bot/contract';

export class MemoryBots implements BotRepository {
  bots: StoredBot[] = [];
  updates: { botId: string; updateId: string }[] = [];
  failNextSave = false;

  async findByBusinessId(businessId: string): Promise<StoredBot | null> {
    return this.bots.find((bot) => bot.businessId === businessId) ?? null;
  }

  async findByTelegramBotId(telegramBotId: string): Promise<StoredBot | null> {
    return this.bots.find((bot) => bot.telegramBotId === telegramBotId) ?? null;
  }

  async findById(id: string): Promise<StoredBot | null> {
    return this.bots.find((bot) => bot.id === id) ?? null;
  }

  async saveBot(bot: StoredBot): Promise<void> {
    if (this.failNextSave) {
      this.failNextSave = false;
      const error = new Error('duplicate key value violates unique constraint') as Error & { code: string };
      error.code = '23505';
      throw error;
    }
    const index = this.bots.findIndex((item) => item.id === bot.id);
    if (index >= 0) this.bots[index] = bot;
    else this.bots.push(bot);
  }

  async deleteById(id: string): Promise<void> {
    this.bots = this.bots.filter((bot) => bot.id !== id);
  }

  async isUpdateProcessed(botId: string, updateId: string): Promise<boolean> {
    return this.updates.some((item) => item.botId === botId && item.updateId === updateId);
  }

  async markUpdateProcessed(botId: string, updateId: string): Promise<void> {
    if (await this.isUpdateProcessed(botId, updateId)) return;
    this.updates.push({ botId, updateId });
  }
}

/** Хранит копии, чтобы тест видел только то, что use-case явно сохранил. */
export class MemoryDialogs implements DialogRepository {
  dialogs: StoredDialog[] = [];
  messages: StoredDialogMessage[] = [];

  async upsertDialog(input: UpsertDialogInput): Promise<StoredDialog> {
    const existing = this.dialogs.find((item) => item.botId === input.botId && item.chatId === input.chatId);
    if (existing) {
      existing.clientName = input.clientName;
      existing.clientUsername = input.clientUsername;
      return { ...existing };
    }
    const created: StoredDialog = { id: randomUUID(), ...input, lastMessageAt: null, unreadCount: 0 };
    this.dialogs.push(created);
    return { ...created };
  }

  async findDialog(businessId: string, dialogId: string): Promise<StoredDialog | null> {
    const found = this.dialogs.find((item) => item.id === dialogId && item.businessId === businessId);
    return found ? { ...found } : null;
  }

  async listDialogs(businessId: string): Promise<DialogWithLastMessage[]> {
    return this.dialogs
      .filter((item) => item.businessId === businessId)
      .sort((a, b) => (b.lastMessageAt?.getTime() ?? 0) - (a.lastMessageAt?.getTime() ?? 0))
      .map((dialog) => ({ dialog: { ...dialog }, lastMessage: this.latest(dialog.id) }));
  }

  async listMessages(dialogId: string): Promise<StoredDialogMessage[]> {
    return this.messages.filter((item) => item.dialogId === dialogId).map((item) => ({ ...item }));
  }

  async lastMessage(dialogId: string): Promise<StoredDialogMessage | null> {
    return this.latest(dialogId);
  }

  async saveMessage(message: StoredDialogMessage): Promise<boolean> {
    const duplicate = message.updateId !== null && this.messages.some((item) => (
      item.dialogId === message.dialogId
      && item.updateId === message.updateId
      && item.direction === message.direction
    ));
    if (duplicate) return false;
    this.messages.push({ ...message });
    return true;
  }

  async updateDelivery(messageId: string, status: MessageStatus, failure: DeliveryFailure | null): Promise<void> {
    const found = this.messages.find((item) => item.id === messageId);
    if (!found) return;
    found.status = status;
    found.failure = failure;
  }

  async hasOutbound(dialogId: string, updateId: string): Promise<boolean> {
    return this.messages.some((item) => (
      item.dialogId === dialogId && item.updateId === updateId && item.direction === 'out'
    ));
  }

  async recordActivity(dialogId: string, at: Date, unread: boolean): Promise<void> {
    const found = this.dialogs.find((item) => item.id === dialogId);
    if (!found) return;
    if (!found.lastMessageAt || found.lastMessageAt < at) found.lastMessageAt = at;
    if (unread) found.unreadCount += 1;
  }

  async markRead(dialogId: string): Promise<void> {
    const found = this.dialogs.find((item) => item.id === dialogId);
    if (found) found.unreadCount = 0;
  }

  private latest(dialogId: string): StoredDialogMessage | null {
    const own = this.messages.filter((item) => item.dialogId === dialogId);
    const last = own[own.length - 1];
    return last ? { ...last } : null;
  }
}

export class FakeTelegram implements TelegramClient {
  calls: string[] = [];
  identities = new Map<string, TelegramIdentity>();
  webhooks = new Map<string, WebhookRegistration>();
  sent: { token: string; chatId: string; text: string; button?: { text: string; url: string } }[] = [];
  blockedChats = new Set<string>();
  failSet = false;
  failDelete = false;
  failSend = false;
  crashSend = false;

  reset() {
    this.calls = [];
    this.identities.clear();
    this.webhooks.clear();
    this.sent = [];
    this.blockedChats.clear();
    this.failSet = false;
    this.failDelete = false;
    this.failSend = false;
    this.crashSend = false;
  }

  allow(token: string, identity: TelegramIdentity) {
    this.identities.set(token, identity);
  }

  async getMe(token: string): Promise<TelegramIdentity | null> {
    this.calls.push('getMe');
    return this.identities.get(token) ?? null;
  }

  async setWebhook(token: string, webhook: WebhookRegistration): Promise<void> {
    this.calls.push('setWebhook');
    if (this.failSet) throw new TelegramCallFailed('setWebhook');
    this.webhooks.set(token, webhook);
  }

  async deleteWebhook(token: string): Promise<void> {
    this.calls.push('deleteWebhook');
    if (this.failDelete) throw new TelegramCallFailed('deleteWebhook');
    this.webhooks.delete(token);
  }

  async sendMessage(
    token: string,
    chatId: string,
    text: string,
    button?: { text: string; url: string },
  ): Promise<void> {
    this.calls.push('sendMessage');
    if (this.blockedChats.has(chatId)) throw new TelegramChatForbidden();
    if (this.failSend) throw new TelegramCallFailed('sendMessage');
    if (this.crashSend) throw new Error('socket hang up');
    this.sent.push(button ? { token, chatId, text, button } : { token, chatId, text });
  }
}

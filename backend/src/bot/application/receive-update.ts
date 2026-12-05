import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ApiException } from '../../common/api.exception';
import { SecretBox } from '../domain/secret-box';
import { webhookSecretMatches } from '../domain/webhook-secret';
import { INVALID_SECRET_MESSAGE, MessageMedia, isStartCommand } from '../contract';
import { BOT_REPOSITORY, BotRepository, StoredBot } from './bot-repository';
import { DialogEvents } from './dialog-events';
import { DIALOG_REPOSITORY, DialogRepository, StoredDialog } from './dialog-repository';
import { isRecord } from './record';
import {
  TELEGRAM_CLIENT,
  TelegramCallFailed,
  TelegramChatForbidden,
  TelegramClient,
  TelegramUnauthorized,
} from './telegram-client';

interface IncomingMessage {
  chatId: string;
  chatType: string;
  text: string;
  media: MessageMedia | null;
  clientName: string;
  clientUsername: string;
}

interface IncomingUpdate {
  updateId: string;
  message: IncomingMessage | null;
}

const FILE_FIELDS = ['document', 'video', 'audio', 'animation', 'video_note'];

@Injectable()
export class ReceiveTelegramUpdate {
  constructor(
    @Inject(BOT_REPOSITORY) private readonly bots: BotRepository,
    @Inject(DIALOG_REPOSITORY) private readonly dialogs: DialogRepository,
    @Inject(TELEGRAM_CLIENT) private readonly telegram: TelegramClient,
    private readonly secrets: SecretBox,
    private readonly events: DialogEvents,
  ) {}

  async execute(botId: string, secretHeader: string | undefined, body: unknown): Promise<void> {
    const bot = await this.bots.findById(botId);
    if (!bot || bot.status !== 'connected' || !webhookSecretMatches(secretHeader, bot.secretHash)) {
      throw new ApiException(401, 'invalid_secret', INVALID_SECRET_MESSAGE);
    }
    const update = readUpdate(body);
    if (!update) return;
    if (await this.bots.isUpdateProcessed(bot.id, update.updateId)) return;

    const message = update.message;
    if (!message || message.chatType !== 'private') {
      await this.bots.markUpdateProcessed(bot.id, update.updateId);
      return;
    }

    const dialog = await this.dialogs.upsertDialog({
      businessId: bot.businessId,
      botId: bot.id,
      chatId: message.chatId,
      clientName: message.clientName,
      clientUsername: message.clientUsername,
    });
    try {
      const receivedAt = new Date();
      const saved = await this.dialogs.saveMessage({
        id: randomUUID(),
        dialogId: dialog.id,
        businessId: bot.businessId,
        updateId: update.updateId,
        direction: 'in',
        text: message.text,
        media: message.media,
        status: 'received',
        failure: null,
        createdAt: receivedAt,
      });
      if (saved) await this.dialogs.recordActivity(dialog.id, receivedAt, true);
      if (!message.media && isStartCommand(message.text, bot.username)) {
        await this.greet(bot, dialog, update.updateId);
      }
    } finally {
      this.events.publish(bot.businessId, { dialogId: dialog.id });
    }
    await this.bots.markUpdateProcessed(bot.id, update.updateId);
  }

  private async greet(bot: StoredBot, dialog: StoredDialog, updateId: string): Promise<void> {
    if (await this.dialogs.hasOutbound(dialog.id, updateId)) return;
    const blocked = await this.sendGreeting(bot.tokenCiphertext, dialog.chatId, bot.greeting);
    const sentAt = new Date();
    await this.dialogs.saveMessage({
      id: randomUUID(),
      dialogId: dialog.id,
      businessId: bot.businessId,
      updateId,
      direction: 'out',
      text: bot.greeting,
      media: null,
      status: blocked ? 'failed' : 'delivered',
      failure: blocked ? 'blocked' : null,
      createdAt: sentAt,
    });
    await this.dialogs.recordActivity(dialog.id, sentAt, false);
  }

  /** true, если клиент уже успел заблокировать бота: повтор webhook этого не исправит. */
  private async sendGreeting(ciphertext: string | null, chatId: string, greeting: string): Promise<boolean> {
    const token = this.secrets.openOrNull(ciphertext);
    if (!token) {
      throw new ApiException(500, 'internal_error', 'Внутренняя ошибка');
    }
    try {
      await this.telegram.sendMessage(token, chatId, greeting);
      return false;
    } catch (error) {
      if (error instanceof TelegramChatForbidden) return true;
      if (error instanceof TelegramCallFailed || error instanceof TelegramUnauthorized) {
        throw new ApiException(502, 'telegram_unavailable', 'Не удалось отправить приветствие');
      }
      throw error;
    }
  }
}

function readUpdate(body: unknown): IncomingUpdate | null {
  if (!isRecord(body) || typeof body.update_id !== 'number' || !Number.isFinite(body.update_id)) {
    return null;
  }
  const updateId = String(body.update_id);
  if (!isRecord(body.message)) return { updateId, message: null };
  const chat = isRecord(body.message.chat) ? body.message.chat : null;
  if (!chat || (typeof chat.id !== 'number' && typeof chat.id !== 'string')) {
    return { updateId, message: null };
  }
  const from = isRecord(body.message.from) ? body.message.from : null;
  const first = typeof from?.first_name === 'string' ? from.first_name : '';
  const last = typeof from?.last_name === 'string' ? from.last_name : '';
  return {
    updateId,
    message: {
      chatId: String(chat.id),
      chatType: typeof chat.type === 'string' ? chat.type : '',
      ...readContent(body.message),
      clientName: [first, last].filter(Boolean).join(' '),
      clientUsername: typeof from?.username === 'string' ? from.username : '',
    },
  };
}

/** Медиа не скачиваем: остаётся вид вложения и подпись. */
function readContent(message: Record<string, unknown>): { text: string; media: MessageMedia | null } {
  if (typeof message.text === 'string') return { text: message.text, media: null };
  const caption = typeof message.caption === 'string' ? message.caption : '';
  return { text: caption, media: mediaKind(message) };
}

function mediaKind(message: Record<string, unknown>): MessageMedia {
  if (message.photo !== undefined) return 'photo';
  if (message.voice !== undefined) return 'voice';
  if (message.sticker !== undefined) return 'sticker';
  if (FILE_FIELDS.some((field) => message[field] !== undefined)) return 'file';
  return 'other';
}

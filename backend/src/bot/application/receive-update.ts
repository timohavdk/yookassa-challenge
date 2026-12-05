import { Inject, Injectable, Optional } from '@nestjs/common';
import { ApiException } from '../../common/api.exception';
import { SecretBox } from '../domain/secret-box';
import { webhookSecretMatches } from '../domain/webhook-secret';
import { INVALID_SECRET_MESSAGE, MessageMedia, isStartCommand } from '../contract';
import { BOT_REPOSITORY, BotRepository, StoredBot } from './bot-repository';
import { deliverText } from './deliver-text';
import { DRAFT_FRESHNESS, DraftFreshness } from './draft-freshness';
import { DialogEvents } from './dialog-events';
import { DIALOG_REPOSITORY, DialogRepository, StoredDialog, newDialogMessage } from './dialog-repository';
import { isRecord } from './record';
import { TELEGRAM_CLIENT, TelegramClient } from './telegram-client';

interface MessageContent {
  text: string;
  media: MessageMedia | null;
}

interface IncomingMessage extends MessageContent {
  chatId: string;
  chatType: string;
  clientName: string;
  clientUsername: string;
}

interface IncomingUpdate {
  updateId: string;
  message: IncomingMessage | null;
}

const FILE_FIELDS = ['document', 'video', 'audio', 'animation', 'video_note'];
const OTHER_CONTENT_FIELDS = ['location', 'venue', 'contact', 'poll', 'dice', 'game', 'story', 'paid_media'];

@Injectable()
export class ReceiveTelegramUpdate {
  constructor(
    @Inject(BOT_REPOSITORY) private readonly bots: BotRepository,
    @Inject(DIALOG_REPOSITORY) private readonly dialogs: DialogRepository,
    @Inject(TELEGRAM_CLIENT) private readonly telegram: TelegramClient,
    private readonly secrets: SecretBox,
    private readonly events: DialogEvents,
    @Optional() @Inject(DRAFT_FRESHNESS) private readonly drafts: DraftFreshness | null = null,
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
      const saved = await this.dialogs.saveMessage(newDialogMessage(dialog, {
        updateId: update.updateId,
        direction: 'in',
        text: message.text,
        media: message.media,
        status: 'received',
        createdAt: receivedAt,
      }));
      if (saved) {
        await this.dialogs.recordActivity(dialog.id, receivedAt, true);
        await this.drafts?.markStale(bot.businessId, dialog.id);
      }
      if (!message.media && isStartCommand(message.text, bot.username)) {
        await this.greet(bot, dialog, update.updateId);
      }
    } finally {
      this.events.publish(bot.businessId, { dialogId: dialog.id });
    }
    await this.bots.markUpdateProcessed(bot.id, update.updateId);
  }

  /** Telegram повторит webhook после 502. Блокировку бота повтор не исправит, поэтому она сохраняется статусом. */
  private async greet(bot: StoredBot, dialog: StoredDialog, updateId: string): Promise<void> {
    if (await this.dialogs.hasOutbound(dialog.id, updateId)) return;
    const token = this.secrets.openOrNull(bot.tokenCiphertext);
    if (!token) {
      throw new ApiException(500, 'internal_error', 'Внутренняя ошибка');
    }
    const failure = await deliverText(this.telegram, token, dialog.chatId, bot.greeting);
    if (failure === 'unavailable') {
      throw new ApiException(502, 'telegram_unavailable', 'Не удалось отправить приветствие');
    }
    const sentAt = new Date();
    await this.dialogs.saveMessage(newDialogMessage(dialog, {
      updateId,
      direction: 'out',
      text: bot.greeting,
      status: failure ? 'failed' : 'delivered',
      failure,
      createdAt: sentAt,
    }));
    await this.dialogs.recordActivity(dialog.id, sentAt, false);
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
  const content = readContent(body.message);
  if (!content) return { updateId, message: null };
  const from = isRecord(body.message.from) ? body.message.from : null;
  const first = typeof from?.first_name === 'string' ? from.first_name : '';
  const last = typeof from?.last_name === 'string' ? from.last_name : '';
  return {
    updateId,
    message: {
      chatId: String(chat.id),
      chatType: typeof chat.type === 'string' ? chat.type : '',
      ...content,
      clientName: [first, last].filter(Boolean).join(' '),
      clientUsername: typeof from?.username === 'string' ? from.username : '',
    },
  };
}

/** Медиа не скачиваем: остаются вид вложения и подпись. Служебные сообщения (null) в чат не попадают. */
function readContent(message: Record<string, unknown>): MessageContent | null {
  if (typeof message.text === 'string') return { text: message.text, media: null };
  const media = mediaKind(message);
  const caption = typeof message.caption === 'string' ? message.caption : '';
  if (!media && !caption) return null;
  return { text: caption, media: media ?? 'other' };
}

function mediaKind(message: Record<string, unknown>): MessageMedia | null {
  if (message.photo !== undefined) return 'photo';
  if (message.voice !== undefined) return 'voice';
  if (message.sticker !== undefined) return 'sticker';
  if (FILE_FIELDS.some((field) => message[field] !== undefined)) return 'file';
  if (OTHER_CONTENT_FIELDS.some((field) => message[field] !== undefined)) return 'other';
  return null;
}

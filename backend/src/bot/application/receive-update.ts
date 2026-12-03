import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ApiException } from '../../common/api.exception';
import { SecretBox } from '../domain/secret-box';
import { webhookSecretMatches } from '../domain/webhook-secret';
import { INVALID_SECRET_MESSAGE, isStartCommand } from '../contract';
import { BOT_REPOSITORY, BotRepository } from './bot-repository';
import { isRecord } from './record';
import { TELEGRAM_CLIENT, TelegramCallFailed, TelegramClient, TelegramUnauthorized } from './telegram-client';

interface IncomingMessage {
  chatId: string;
  chatType: string;
  text: string;
  clientName: string;
  clientUsername: string;
}

interface IncomingUpdate {
  updateId: string;
  message: IncomingMessage | null;
}

@Injectable()
export class ReceiveTelegramUpdate {
  constructor(
    @Inject(BOT_REPOSITORY) private readonly bots: BotRepository,
    @Inject(TELEGRAM_CLIENT) private readonly telegram: TelegramClient,
    private readonly secrets: SecretBox,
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

    const dialog = await this.bots.upsertDialog({
      businessId: bot.businessId,
      botId: bot.id,
      chatId: message.chatId,
      clientName: message.clientName,
      clientUsername: message.clientUsername,
    });
    await this.bots.saveMessage({
      id: randomUUID(),
      dialogId: dialog.id,
      businessId: bot.businessId,
      updateId: update.updateId,
      direction: 'in',
      text: message.text,
    });

    if (isStartCommand(message.text, bot.username)) {
      const alreadySent = await this.bots.hasOutbound(dialog.id, update.updateId);
      if (!alreadySent) {
        await this.sendGreeting(bot.tokenCiphertext, message.chatId, bot.greeting);
        await this.bots.saveMessage({
          id: randomUUID(),
          dialogId: dialog.id,
          businessId: bot.businessId,
          updateId: update.updateId,
          direction: 'out',
          text: bot.greeting,
        });
      }
    }
    await this.bots.markUpdateProcessed(bot.id, update.updateId);
  }

  private async sendGreeting(ciphertext: string | null, chatId: string, greeting: string): Promise<void> {
    if (!ciphertext) {
      throw new ApiException(500, 'internal_error', 'Внутренняя ошибка');
    }
    let token: string;
    try {
      token = this.secrets.open(ciphertext);
    } catch {
      throw new ApiException(500, 'internal_error', 'Внутренняя ошибка');
    }
    try {
      await this.telegram.sendMessage(token, chatId, greeting);
    } catch (error) {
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
      text: typeof body.message.text === 'string' ? body.message.text : '',
      clientName: [first, last].filter(Boolean).join(' '),
      clientUsername: typeof from?.username === 'string' ? from.username : '',
    },
  };
}

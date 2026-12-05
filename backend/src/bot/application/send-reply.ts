import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ApiException } from '../../common/api.exception';
import {
  BOT_NOT_CONNECTED_MESSAGE,
  DeliveryFailure,
  MESSAGE_EMPTY_MESSAGE,
  SendMessageResponse,
} from '../contract';
import { SecretBox } from '../domain/secret-box';
import { splitMessage } from '../domain/split-message';
import { BOT_REPOSITORY, BotRepository } from './bot-repository';
import { DialogEvents } from './dialog-events';
import { DIALOG_REPOSITORY, DialogRepository, StoredDialog, StoredDialogMessage } from './dialog-repository';
import { presentDialog, presentMessage, requireDialog } from './dialog-view';
import { isRecord } from './record';
import {
  TELEGRAM_CLIENT,
  TelegramCallFailed,
  TelegramChatForbidden,
  TelegramClient,
  TelegramUnauthorized,
} from './telegram-client';

@Injectable()
export class SendReply {
  constructor(
    @Inject(BOT_REPOSITORY) private readonly bots: BotRepository,
    @Inject(DIALOG_REPOSITORY) private readonly dialogs: DialogRepository,
    @Inject(TELEGRAM_CLIENT) private readonly telegram: TelegramClient,
    private readonly secrets: SecretBox,
    private readonly events: DialogEvents,
  ) {}

  async execute(businessId: string, dialogId: string, body: unknown): Promise<SendMessageResponse> {
    const dialog = await requireDialog(this.dialogs, businessId, dialogId);
    const text = isRecord(body) && typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) throw new ApiException(422, 'message_empty', MESSAGE_EMPTY_MESSAGE);
    const token = await this.botToken(businessId, dialog.botId);

    const sentAt = new Date();
    const parts = splitMessage(text).map((part) => outgoing(dialog, part, sentAt));
    for (const message of parts) await this.dialogs.saveMessage(message);
    await this.dialogs.recordActivity(dialog.id, sentAt, false);

    let failure: DeliveryFailure | null = null;
    for (const message of parts) {
      if (!failure) failure = await this.deliver(token, dialog.chatId, message.text);
      message.status = failure ? 'failed' : 'delivered';
      message.failure = failure;
      await this.dialogs.updateDelivery(message.id, message.status, message.failure);
    }
    this.events.publish(businessId, { dialogId: dialog.id });

    const [fresh, lastMessage] = await Promise.all([
      this.dialogs.findDialog(businessId, dialog.id),
      this.dialogs.lastMessage(dialog.id),
    ]);
    return {
      dialog: presentDialog(fresh ?? dialog, lastMessage),
      messages: parts.map(presentMessage),
    };
  }

  private async botToken(businessId: string, botId: string): Promise<string> {
    const bot = await this.bots.findByBusinessId(businessId);
    const token = bot?.status === 'connected' && bot.id === botId
      ? this.secrets.openOrNull(bot.tokenCiphertext)
      : null;
    if (!token) throw new ApiException(409, 'bot_not_connected', BOT_NOT_CONNECTED_MESSAGE);
    return token;
  }

  private async deliver(token: string, chatId: string, text: string): Promise<DeliveryFailure | null> {
    try {
      await this.telegram.sendMessage(token, chatId, text);
      return null;
    } catch (error) {
      if (error instanceof TelegramChatForbidden) return 'blocked';
      if (error instanceof TelegramCallFailed || error instanceof TelegramUnauthorized) return 'unavailable';
      throw error;
    }
  }
}

function outgoing(dialog: StoredDialog, text: string, createdAt: Date): StoredDialogMessage {
  return {
    id: randomUUID(),
    dialogId: dialog.id,
    businessId: dialog.businessId,
    updateId: null,
    direction: 'out',
    text,
    media: null,
    status: 'sending',
    failure: null,
    createdAt,
  };
}

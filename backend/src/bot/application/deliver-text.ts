import { Logger } from '@nestjs/common';
import { DeliveryFailure } from '../contract';
import {
  TelegramCallFailed,
  TelegramChatForbidden,
  TelegramClient,
  TelegramUnauthorized,
} from './telegram-client';

const logger = new Logger('TelegramDelivery');

/** Любой исход сводится к статусу, чтобы сообщение не осталось «Отправляется» навсегда. */
export async function deliverText(
  telegram: TelegramClient,
  token: string,
  chatId: string,
  text: string,
  button?: { text: string; url: string },
): Promise<DeliveryFailure | null> {
  try {
    await telegram.sendMessage(token, chatId, text, button);
    return null;
  } catch (error) {
    if (error instanceof TelegramChatForbidden) return 'blocked';
    if (!(error instanceof TelegramCallFailed) && !(error instanceof TelegramUnauthorized)) {
      logger.error(error instanceof Error ? error.message : String(error));
    }
    return 'unavailable';
  }
}

import { ApiException } from '../../common/api.exception';
import {
  BOT_TAKEN_MESSAGE,
  BOTFATHER_URL,
  INVALID_TOKEN_MESSAGE,
  isBotToken,
} from '../contract';
import { BotRepository, StoredBot } from './bot-repository';
import { isRecord } from './record';
import { TelegramCallFailed, TelegramClient, TelegramIdentity } from './telegram-client';

export function readToken(body: unknown): string {
  if (!isRecord(body) || typeof body.token !== 'string') return '';
  return body.token.trim();
}

export function readGreeting(body: unknown): string {
  if (!isRecord(body) || typeof body.greeting !== 'string') return '';
  return body.greeting.trim();
}

export async function identifyBot(
  telegram: TelegramClient,
  bots: BotRepository,
  businessId: string,
  token: string,
): Promise<{ identity: TelegramIdentity; own: StoredBot | null }> {
  if (!isBotToken(token)) {
    throw invalidToken();
  }
  let identity: TelegramIdentity | null;
  try {
    identity = await telegram.getMe(token);
  } catch (error) {
    if (error instanceof TelegramCallFailed) {
      throw new ApiException(502, 'telegram_unavailable', 'Telegram не отвечает. Попробуйте ещё раз.');
    }
    throw error;
  }
  if (!identity?.id || !identity.username) {
    throw invalidToken();
  }
  const [own, holder] = await Promise.all([
    bots.findByBusinessId(businessId),
    bots.findByTelegramBotId(identity.id),
  ]);
  if (holder && holder.businessId !== businessId) {
    throw new ApiException(409, 'bot_taken', BOT_TAKEN_MESSAGE);
  }
  if (own && own.telegramBotId !== identity.id) {
    throw new ApiException(
      409,
      'bot_replacement_forbidden',
      `Заменить бота на другого нельзя. К бизнесу привязан @${own.username}.`,
    );
  }
  return { identity, own };
}

function invalidToken(): ApiException {
  return new ApiException(422, 'invalid_token', INVALID_TOKEN_MESSAGE, {
    instructionUrl: BOTFATHER_URL,
  });
}

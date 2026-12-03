import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ApiException } from '../../common/api.exception';
import { isUniqueViolation } from '../../auth/infrastructure/persistence/unique-violation';
import { randomToken } from '../../common/crypto.util';
import { SecretBox } from '../domain/secret-box';
import { hashWebhookSecret } from '../domain/webhook-secret';
import {
  BOT_ALREADY_CONNECTED_MESSAGE,
  BOT_TAKEN_MESSAGE,
  BOTFATHER_URL,
  BotView,
  GREETING_INVALID_MESSAGE,
  INVALID_TOKEN_MESSAGE,
  WEBHOOK_FAILED_MESSAGE,
  WEBHOOK_NOT_CONFIGURED_MESSAGE,
  maskBotToken,
} from '../contract';
import { BOT_REPOSITORY, BotRepository, StoredBot } from './bot-repository';
import { BOT_RUNTIME, BotRuntime } from './bot-runtime';
import { presentBot } from './bot-view';
import { identifyBot, readGreeting, readToken } from './identify-bot';
import { TELEGRAM_CLIENT, TelegramCallFailed, TelegramClient, TelegramIdentity, TelegramUnauthorized } from './telegram-client';

@Injectable()
export class ConnectBot {
  constructor(
    @Inject(BOT_REPOSITORY) private readonly bots: BotRepository,
    @Inject(TELEGRAM_CLIENT) private readonly telegram: TelegramClient,
    private readonly secrets: SecretBox,
    @Inject(BOT_RUNTIME) private readonly runtime: BotRuntime,
  ) {}

  async execute(businessId: string, body: unknown): Promise<BotView> {
    const token = readToken(body);
    const greeting = readGreeting(body);
    const base = webhookBase(this.runtime.webhookBaseUrl);
    if (!base) {
      throw new ApiException(503, 'webhook_not_configured', WEBHOOK_NOT_CONFIGURED_MESSAGE);
    }
    if (!greeting || greeting.length > 4096) {
      throw new ApiException(422, 'greeting_invalid', GREETING_INVALID_MESSAGE);
    }
    const { identity, own } = await identifyBot(this.telegram, this.bots, businessId, token);
    if (own?.status === 'connected') {
      throw new ApiException(409, 'bot_already_connected', BOT_ALREADY_CONNECTED_MESSAGE);
    }
    const created = !own;
    const id = own?.id ?? randomUUID();
    if (created) {
      try {
        await this.bots.saveBot(reservedBot(id, businessId, identity, greeting));
      } catch (error) {
        if (isUniqueViolation(error)) throw await this.claimConflict(identity.id, businessId);
        throw error;
      }
    }
    const secret = randomToken();
    const url = `${base}/telegram/webhook/${id}`;
    try {
      await this.telegram.setWebhook(token, { url, secretToken: secret });
    } catch (error) {
      if (created) await this.bots.deleteById(id);
      if (error instanceof TelegramUnauthorized) {
        throw new ApiException(422, 'invalid_token', INVALID_TOKEN_MESSAGE, {
          instructionUrl: BOTFATHER_URL,
        });
      }
      if (error instanceof TelegramCallFailed) {
        throw new ApiException(502, 'webhook_failed', WEBHOOK_FAILED_MESSAGE);
      }
      throw error;
    }
    const record: StoredBot = {
      id,
      businessId,
      telegramBotId: identity.id,
      name: identity.name,
      username: identity.username,
      tokenCiphertext: this.secrets.seal(token),
      tokenMask: maskBotToken(token),
      secretHash: hashWebhookSecret(secret),
      greeting,
      status: 'connected',
      connectedAt: new Date(),
      disconnectedAt: null,
    };
    await this.bots.saveBot(record);
    return presentBot(record);
  }

  private async claimConflict(telegramBotId: string, businessId: string): Promise<ApiException> {
    const holder = await this.bots.findByTelegramBotId(telegramBotId);
    if (holder?.businessId === businessId) {
      return new ApiException(409, 'bot_already_connected', BOT_ALREADY_CONNECTED_MESSAGE);
    }
    return new ApiException(409, 'bot_taken', BOT_TAKEN_MESSAGE);
  }
}

function webhookBase(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:') return null;
    const path = url.pathname.replace(/\/$/, '');
    return `${url.origin}${path === '/' ? '' : path}`;
  } catch {
    return null;
  }
}

function reservedBot(
  id: string,
  businessId: string,
  identity: TelegramIdentity,
  greeting: string,
): StoredBot {
  return {
    id,
    businessId,
    telegramBotId: identity.id,
    name: identity.name,
    username: identity.username,
    tokenCiphertext: null,
    tokenMask: '',
    secretHash: null,
    greeting,
    status: 'disconnected',
    connectedAt: null,
    disconnectedAt: null,
  };
}

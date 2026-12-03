import { Inject, Injectable } from '@nestjs/common';
import { ApiException } from '../../common/api.exception';
import { SecretBox } from '../domain/secret-box';
import {
  BOT_NOT_CONNECTED_MESSAGE,
  BotView,
  DISCONNECT_FAILED_MESSAGE,
} from '../contract';
import { BOT_REPOSITORY, BotRepository } from './bot-repository';
import { presentBot } from './bot-view';
import { TELEGRAM_CLIENT, TelegramCallFailed, TelegramClient, TelegramUnauthorized } from './telegram-client';

@Injectable()
export class DisconnectBot {
  constructor(
    @Inject(BOT_REPOSITORY) private readonly bots: BotRepository,
    @Inject(TELEGRAM_CLIENT) private readonly telegram: TelegramClient,
    private readonly secrets: SecretBox,
  ) {}

  async execute(businessId: string): Promise<BotView> {
    const own = await this.bots.findByBusinessId(businessId);
    if (!own || own.status !== 'connected' || !own.tokenCiphertext) {
      throw new ApiException(404, 'bot_not_connected', BOT_NOT_CONNECTED_MESSAGE);
    }
    let token: string;
    try {
      token = this.secrets.open(own.tokenCiphertext);
    } catch {
      throw new ApiException(404, 'bot_not_connected', BOT_NOT_CONNECTED_MESSAGE);
    }
    try {
      await this.telegram.deleteWebhook(token);
    } catch (error) {
      if (!(error instanceof TelegramUnauthorized)) {
        if (error instanceof TelegramCallFailed) {
          throw new ApiException(502, 'webhook_failed', DISCONNECT_FAILED_MESSAGE);
        }
        throw error;
      }
    }
    const saved = {
      ...own,
      status: 'disconnected' as const,
      tokenCiphertext: null,
      tokenMask: '',
      secretHash: null,
      disconnectedAt: new Date(),
    };
    await this.bots.saveBot(saved);
    return presentBot(saved);
  }
}

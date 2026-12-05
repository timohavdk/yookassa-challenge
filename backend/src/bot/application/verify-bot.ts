import { Inject, Injectable } from '@nestjs/common';
import { VerifyBotResponse, botLink } from '../contract';
import { BOT_REPOSITORY, BotRepository } from './bot-repository';
import { identifyBot, readToken } from './identify-bot';
import { TELEGRAM_CLIENT, TelegramClient } from './telegram-client';

@Injectable()
export class VerifyBot {
  constructor(
    @Inject(BOT_REPOSITORY) private readonly bots: BotRepository,
    @Inject(TELEGRAM_CLIENT) private readonly telegram: TelegramClient,
  ) {}

  async execute(businessId: string, body: unknown): Promise<VerifyBotResponse> {
    const token = readToken(body);
    const { identity } = await identifyBot(this.telegram, this.bots, businessId, token);
    return {
      telegramBotId: identity.id,
      name: identity.name,
      username: identity.username,
      link: botLink(identity.username),
    };
  }
}

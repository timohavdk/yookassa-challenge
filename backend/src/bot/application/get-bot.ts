import { Inject, Injectable } from '@nestjs/common';
import { BotView } from '../contract';
import { BOT_REPOSITORY, BotRepository } from './bot-repository';
import { presentBot } from './bot-view';

@Injectable()
export class GetBot {
  constructor(@Inject(BOT_REPOSITORY) private readonly bots: BotRepository) {}

  async execute(businessId: string): Promise<BotView> {
    return presentBot(await this.bots.findByBusinessId(businessId));
  }
}

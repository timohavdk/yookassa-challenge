import { Inject, Injectable } from '@nestjs/common';
import { ApiException } from '../../common/api.exception';
import { BusinessLookup } from '../../business/business-lookup';
import { BOT_REPOSITORY, BotRepository } from './bot-repository';

@Injectable()
export class BotReadiness {
  constructor(
    private readonly lookup: BusinessLookup,
    @Inject(BOT_REPOSITORY) private readonly bots: BotRepository,
  ) {}

  async forUser(userId: string): Promise<boolean> {
    try {
      const businessId = await this.lookup.idForUser(userId);
      const bot = await this.bots.findByBusinessId(businessId);
      return bot?.status === 'connected';
    } catch (error) {
      if (error instanceof ApiException && error.getStatus() === 404) return false;
      throw error;
    }
  }
}

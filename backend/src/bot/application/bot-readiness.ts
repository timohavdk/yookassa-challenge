import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BusinessOrm } from '../../auth/infrastructure/persistence/business.orm-entity';
import { BOT_REPOSITORY, BotRepository } from './bot-repository';

@Injectable()
export class BotReadiness {
  constructor(
    @InjectRepository(BusinessOrm) private readonly businesses: Repository<BusinessOrm>,
    @Inject(BOT_REPOSITORY) private readonly bots: BotRepository,
  ) {}

  async forUser(userId: string): Promise<boolean> {
    const business = await this.businesses.findOne({ where: { userId } });
    if (!business) return false;
    const bot = await this.bots.findByBusinessId(business.id);
    return bot?.status === 'connected';
  }
}

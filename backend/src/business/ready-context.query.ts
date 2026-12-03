import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BusinessOrm } from '../auth/infrastructure/persistence/business.orm-entity';
import { CONTEXT_REPOSITORY, ContextRepository } from './application/context-repository';

@Injectable()
export class ReadyContextQuery {
  constructor(
    @InjectRepository(BusinessOrm) private readonly businesses: Repository<BusinessOrm>,
    @Inject(CONTEXT_REPOSITORY) private readonly contexts: ContextRepository,
  ) {}

  async forUser(userId: string): Promise<boolean> {
    const business = await this.businesses.findOne({ where: { userId } });
    if (!business) return false;
    return this.contexts.hasReady(business.id);
  }
}

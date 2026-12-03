import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiException } from '../common/api.exception';
import { BusinessOrm } from '../auth/infrastructure/persistence/business.orm-entity';

@Injectable()
export class BusinessLookup {
  constructor(
    @InjectRepository(BusinessOrm) private readonly businesses: Repository<BusinessOrm>,
  ) {}

  async idForUser(userId: string): Promise<string> {
    const business = await this.businesses.findOne({ where: { userId } });
    if (!business) throw new ApiException(404, 'business_missing', 'Бизнес не найден');
    return business.id;
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { ApiException } from '../../common/api.exception';
import { BusinessLookup } from '../../business/business-lookup';
import { YOOKASSA_REPOSITORY, YooKassaRepository } from './yookassa-repository';

/** Чек-лист онбординга читает статус из базы и не ходит в ЮKassa. */
@Injectable()
export class YooKassaChecklist {
  constructor(
    private readonly lookup: BusinessLookup,
    @Inject(YOOKASSA_REPOSITORY) private readonly shops: YooKassaRepository,
  ) {}

  async forUser(userId: string): Promise<boolean> {
    try {
      const businessId = await this.lookup.idForUser(userId);
      const shop = await this.shops.findByBusinessId(businessId);
      return shop?.status === 'connected';
    } catch (error) {
      if (error instanceof ApiException && error.getStatus() === 404) return false;
      throw error;
    }
  }
}

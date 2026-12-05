import { Inject, Injectable } from '@nestjs/common';
import { YooKassaView } from '../contract';
import { presentConnection } from './present-yookassa';
import { YOOKASSA_REPOSITORY, YooKassaRepository } from './yookassa-repository';

@Injectable()
export class GetYooKassa {
  constructor(@Inject(YOOKASSA_REPOSITORY) private readonly shops: YooKassaRepository) {}

  async execute(businessId: string): Promise<YooKassaView> {
    return presentConnection(await this.shops.findByBusinessId(businessId));
  }
}

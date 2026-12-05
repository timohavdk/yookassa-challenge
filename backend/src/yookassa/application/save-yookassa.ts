import { Inject, Injectable } from '@nestjs/common';
import { SecretBox } from '../../bot/domain/secret-box';
import { YooKassaView } from '../contract';
import { presentShop } from './present-yookassa';
import { readCredentials } from './read-credentials';
import { loadProfile, storeConnectedShop } from './shop-connection';
import { YOOKASSA_API, YooKassaApi } from './yookassa-api';
import { YooKassaEvents } from './yookassa-events';
import { YOOKASSA_REPOSITORY, YooKassaRepository } from './yookassa-repository';

@Injectable()
export class SaveYooKassa {
  constructor(
    @Inject(YOOKASSA_REPOSITORY) private readonly shops: YooKassaRepository,
    @Inject(YOOKASSA_API) private readonly api: YooKassaApi,
    private readonly secrets: SecretBox,
    private readonly events: YooKassaEvents,
  ) {}

  async execute(businessId: string, body: unknown): Promise<YooKassaView> {
    const input = readCredentials(body);
    const profile = await loadProfile(this.api, input);
    const existing = await this.shops.findByBusinessId(businessId);
    const saved = await storeConnectedShop(
      this.shops,
      this.secrets,
      this.events,
      businessId,
      input.secretKey,
      profile,
      existing,
    );
    return presentShop(saved);
  }
}

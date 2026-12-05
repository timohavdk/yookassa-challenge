import { Inject, Injectable } from '@nestjs/common';
import { SecretBox } from '../../bot/domain/secret-box';
import { YooKassaReadiness, YooKassaState } from '../../invoices/application/yookassa-readiness';
import { YOOKASSA_API, YooKassaApi, YooKassaUnauthorized } from './yookassa-api';
import { YooKassaEvents } from './yookassa-events';
import { YOOKASSA_REPOSITORY, StoredYooKassaShop, YooKassaRepository } from './yookassa-repository';

const DISCONNECTED: YooKassaState = { connected: false, receiptsEnabled: false };

/**
 * Следующий запрос к ЮKassa с сохранённым ключом (открытие счетов, сверка статуса)
 * при 401 помечает магазин отключённым. Сбой сети статус не меняет.
 */
@Injectable()
export class StoredYooKassaReadiness implements YooKassaReadiness {
  constructor(
    @Inject(YOOKASSA_REPOSITORY) private readonly shops: YooKassaRepository,
    @Inject(YOOKASSA_API) private readonly api: YooKassaApi,
    private readonly secrets: SecretBox,
    private readonly events: YooKassaEvents,
  ) {}

  async forBusiness(businessId: string): Promise<YooKassaState> {
    const row = await this.shops.findByBusinessId(businessId);
    if (!row || row.status !== 'connected') return DISCONNECTED;
    const secret = this.secrets.openOrNull(row.secretCiphertext);
    if (!secret) {
      await this.markDisconnected(row);
      return DISCONNECTED;
    }
    try {
      await this.api.me(row.shopId, secret);
      return { connected: true, receiptsEnabled: row.receiptsEnabled };
    } catch (error) {
      if (error instanceof YooKassaUnauthorized) {
        await this.markDisconnected(row);
        return DISCONNECTED;
      }
      return { connected: true, receiptsEnabled: row.receiptsEnabled };
    }
  }

  private async markDisconnected(row: StoredYooKassaShop): Promise<void> {
    if (row.status === 'disconnected') return;
    await this.shops.save({
      ...row,
      status: 'disconnected',
      disconnectedAt: new Date(),
    });
    this.events.publish(row.businessId, { status: 'disconnected' });
  }
}

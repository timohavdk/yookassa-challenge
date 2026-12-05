import { Inject, Injectable } from '@nestjs/common';
import { SecretBox } from '../../bot/domain/secret-box';
import { YooKassaReadiness, YooKassaState } from '../../invoices/application/yookassa-readiness';
import { markTokenDisconnected } from './token-connection';
import { YooKassaEvents } from './yookassa-events';
import { YOOKASSA_REPOSITORY, YooKassaRepository } from './yookassa-repository';

const DISCONNECTED: YooKassaState = { connected: false, receiptsEnabled: false };
const CONNECTED: YooKassaState = { connected: true, receiptsEnabled: false };

/**
 * Панель агента смотрит сохранённый статус, а не живой tools/list.
 * Сбой или отказ MCP при открытии чата не должен требовать подключить ЮKassa заново,
 * пока в базе статус connected и токен расшифровывается.
 * Отказ авторизации на create_payment / get_payment помечает подключение отключённым.
 * Чеки через MCP не отправляются, поэтому receiptsEnabled всегда false.
 */
@Injectable()
export class StoredYooKassaReadiness implements YooKassaReadiness {
  constructor(
    @Inject(YOOKASSA_REPOSITORY) private readonly connections: YooKassaRepository,
    private readonly secrets: SecretBox,
    private readonly events: YooKassaEvents,
  ) {}

  async forBusiness(businessId: string): Promise<YooKassaState> {
    const row = await this.connections.findByBusinessId(businessId);
    if (!row || row.status !== 'connected') return DISCONNECTED;
    const token = this.secrets.openOrNull(row.secretCiphertext);
    if (!token) {
      await markTokenDisconnected(this.connections, this.events, row);
      return DISCONNECTED;
    }
    return CONNECTED;
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { SecretBox } from '../../bot/domain/secret-box';
import { YooKassaReadiness, YooKassaState } from '../../invoices/application/yookassa-readiness';
import { hasPaymentTools } from '../contract';
import { markTokenDisconnected } from './token-connection';
import { YOOKASSA_MCP, McpCallFailed, McpUnauthorized, YooKassaMcp } from './yookassa-mcp';
import { YooKassaEvents } from './yookassa-events';
import { YOOKASSA_REPOSITORY, YooKassaRepository } from './yookassa-repository';

const DISCONNECTED: YooKassaState = { connected: false, receiptsEnabled: false };
const CONNECTED: YooKassaState = { connected: true, receiptsEnabled: false };

/**
 * Следующий запрос к MCP с сохранённым токеном (открытие счетов, сверка статуса)
 * при отказе авторизации помечает подключение отключённым. Сбой сети статус не меняет.
 * Чеки через MCP не отправляются, поэтому receiptsEnabled всегда false.
 */
@Injectable()
export class StoredYooKassaReadiness implements YooKassaReadiness {
  constructor(
    @Inject(YOOKASSA_REPOSITORY) private readonly connections: YooKassaRepository,
    @Inject(YOOKASSA_MCP) private readonly mcp: YooKassaMcp,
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
    try {
      const tools = await this.mcp.listTools(token, businessId);
      if (!hasPaymentTools(tools)) {
        await markTokenDisconnected(this.connections, this.events, row);
        return DISCONNECTED;
      }
      return CONNECTED;
    } catch (error) {
      if (error instanceof McpUnauthorized) {
        await markTokenDisconnected(this.connections, this.events, row);
        return DISCONNECTED;
      }
      if (error instanceof McpCallFailed) return CONNECTED;
      throw error;
    }
  }

}

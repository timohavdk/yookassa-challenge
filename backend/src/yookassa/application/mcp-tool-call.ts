import { Inject, Injectable } from '@nestjs/common';
import { SecretBox } from '../../bot/domain/secret-box';
import { markTokenDisconnected } from './token-connection';
import { McpCallFailed, McpUnauthorized, YOOKASSA_MCP, YooKassaMcp } from './yookassa-mcp';
import { YooKassaEvents } from './yookassa-events';
import { YOOKASSA_REPOSITORY, YooKassaRepository } from './yookassa-repository';

/**
 * Расшифровывает токен там, где он хранится, и просит агента вызвать инструмент MCP.
 * При отказе авторизации подключение помечается отключённым.
 */
@Injectable()
export class McpToolCall {
  constructor(
    @Inject(YOOKASSA_REPOSITORY) private readonly connections: YooKassaRepository,
    @Inject(YOOKASSA_MCP) private readonly mcp: YooKassaMcp,
    private readonly secrets: SecretBox,
    private readonly events: YooKassaEvents,
  ) {}

  async execute(
    businessId: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const row = await this.connections.findByBusinessId(businessId);
    if (!row || row.status !== 'connected') throw new McpUnauthorized();
    const token = this.secrets.openOrNull(row.secretCiphertext);
    if (!token) {
      await markTokenDisconnected(this.connections, this.events, row);
      throw new McpUnauthorized();
    }
    try {
      return await this.mcp.callTool(token, name, args, businessId);
    } catch (error) {
      if (error instanceof McpUnauthorized) {
        await markTokenDisconnected(this.connections, this.events, row);
        throw error;
      }
      if (error instanceof McpCallFailed) throw error;
      throw new McpCallFailed();
    }
  }
}

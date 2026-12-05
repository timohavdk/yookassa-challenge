import { Inject, Injectable } from '@nestjs/common';
import { SecretBox } from '../../bot/domain/secret-box';
import { VerifyYooKassaResponse, maskMcpToken } from '../contract';
import { presentVerification } from './present-yookassa';
import { readMcpToken } from './read-credentials';
import { listAcceptedTools, storeConnectedToken } from './token-connection';
import { YOOKASSA_MCP, YooKassaMcp } from './yookassa-mcp';
import { YooKassaEvents } from './yookassa-events';
import { YOOKASSA_REPOSITORY, YooKassaRepository } from './yookassa-repository';

@Injectable()
export class VerifyYooKassa {
  constructor(
    @Inject(YOOKASSA_REPOSITORY) private readonly connections: YooKassaRepository,
    @Inject(YOOKASSA_MCP) private readonly mcp: YooKassaMcp,
    private readonly secrets: SecretBox,
    private readonly events: YooKassaEvents,
  ) {}

  async execute(businessId: string, body: unknown): Promise<VerifyYooKassaResponse> {
    const input = readMcpToken(body);
    const tools = await listAcceptedTools(this.mcp, input);
    const existing = await this.connections.findByBusinessId(businessId);
    if (existing) {
      await storeConnectedToken(
        this.connections,
        this.secrets,
        this.events,
        businessId,
        input.mcpToken,
        existing,
      );
    }
    return presentVerification(maskMcpToken(input.mcpToken), tools);
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { VerifyYooKassaResponse, maskMcpToken } from '../contract';
import { presentVerification } from './present-yookassa';
import { readMcpToken } from './read-credentials';
import { listAcceptedTools } from './token-connection';
import { YOOKASSA_MCP, YooKassaMcp } from './yookassa-mcp';

/** Проверка не записывает токен. Сохранение — отдельный запрос. */
@Injectable()
export class VerifyYooKassa {
  constructor(@Inject(YOOKASSA_MCP) private readonly mcp: YooKassaMcp) {}

  async execute(businessId: string, body: unknown): Promise<VerifyYooKassaResponse> {
    const input = readMcpToken(body);
    const tools = await listAcceptedTools(this.mcp, input, businessId);
    return presentVerification(maskMcpToken(input.mcpToken), tools);
  }
}

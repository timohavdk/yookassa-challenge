import { ApiException } from '../../common/api.exception';
import {
  MCP_TOKEN_INVALID_CODE,
  MCP_TOKEN_INVALID_MESSAGE,
  VerifyYooKassaRequest,
} from '../contract';

export function readMcpToken(body: unknown): VerifyYooKassaRequest {
  const record = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const mcpToken = typeof record.mcpToken === 'string' ? record.mcpToken.trim() : '';
  if (!mcpToken || mcpToken.length > 2048 || /\s/.test(mcpToken)) {
    throw new ApiException(422, MCP_TOKEN_INVALID_CODE, MCP_TOKEN_INVALID_MESSAGE);
  }
  return { mcpToken };
}

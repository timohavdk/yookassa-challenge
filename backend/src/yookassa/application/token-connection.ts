import { randomUUID } from 'crypto';
import { SecretBox } from '../../bot/domain/secret-box';
import { ApiException } from '../../common/api.exception';
import {
  INVALID_TOKEN_CODE,
  INVALID_TOKEN_MESSAGE,
  MCP_TOOLS_MISSING_CODE,
  MCP_TOOLS_MISSING_MESSAGE,
  VerifyYooKassaRequest,
  YOOKASSA_INSTRUCTION_URL,
  YOOKASSA_UNAVAILABLE_CODE,
  YOOKASSA_UNAVAILABLE_MESSAGE,
  hasPaymentTools,
  maskMcpToken,
} from '../contract';
import { McpCallFailed, McpUnauthorized, YooKassaMcp } from './yookassa-mcp';
import { YooKassaEvents } from './yookassa-events';
import { StoredYooKassaConnection, YooKassaRepository } from './yookassa-repository';

export async function listAcceptedTools(
  mcp: YooKassaMcp,
  input: VerifyYooKassaRequest,
  businessId: string,
): Promise<string[]> {
  let tools: string[];
  try {
    tools = await mcp.listTools(input.mcpToken, businessId);
  } catch (error) {
    if (error instanceof McpUnauthorized) {
      throw new ApiException(422, INVALID_TOKEN_CODE, INVALID_TOKEN_MESSAGE, {
        instructionUrl: YOOKASSA_INSTRUCTION_URL,
      });
    }
    if (error instanceof McpCallFailed) {
      throw new ApiException(502, YOOKASSA_UNAVAILABLE_CODE, YOOKASSA_UNAVAILABLE_MESSAGE);
    }
    throw error;
  }
  if (!hasPaymentTools(tools)) {
    throw new ApiException(422, MCP_TOOLS_MISSING_CODE, MCP_TOOLS_MISSING_MESSAGE, {
      instructionUrl: YOOKASSA_INSTRUCTION_URL,
    });
  }
  return tools;
}

export function connectedToken(
  existing: StoredYooKassaConnection | null,
  businessId: string,
  mcpToken: string,
  secrets: SecretBox,
): StoredYooKassaConnection {
  return {
    id: existing?.id ?? randomUUID(),
    businessId,
    secretCiphertext: secrets.seal(mcpToken),
    secretMask: maskMcpToken(mcpToken),
    status: 'connected',
    connectedAt: new Date(),
    disconnectedAt: null,
  };
}

export async function markTokenDisconnected(
  connections: YooKassaRepository,
  events: YooKassaEvents,
  row: StoredYooKassaConnection,
): Promise<void> {
  if (row.status === 'disconnected') return;
  await connections.save({
    ...row,
    status: 'disconnected',
    disconnectedAt: new Date(),
  });
  events.publish(row.businessId, { status: 'disconnected' });
}

/** Повторная проверка уже сохранённого подключения заменяет токен. Первый раз только проверяет. */
export async function storeConnectedToken(
  connections: YooKassaRepository,
  secrets: SecretBox,
  events: YooKassaEvents,
  businessId: string,
  mcpToken: string,
  existing: StoredYooKassaConnection | null,
): Promise<StoredYooKassaConnection> {
  const saved = connectedToken(existing, businessId, mcpToken, secrets);
  await connections.save(saved);
  events.publish(businessId, { status: 'connected' });
  return saved;
}

/**
 * Контракт use-case «Подключение ЮKassa».
 * Зеркало запроса и ответа: frontend/app/shared/api/yookassa.ts и agent/contract.py.
 *
 * Токен MCP в ответах не возвращается — только маска.
 * Подключение не меняет настройки магазина в ЮKassa, в том числе HTTP-уведомления.
 */

export const YOOKASSA_INSTRUCTION_URL = 'https://yookassa.ru/developers/payment-acceptance/integration-scenarios/mcp-server/quick-start';
export const YOOKASSA_MCP_URL = 'https://mcp.yookassa.ru';

export const YOOKASSA_CONNECTION_STATUSES = ['empty', 'connected', 'disconnected'] as const;
export type YooKassaConnectionStatus = (typeof YOOKASSA_CONNECTION_STATUSES)[number];

export const REQUIRED_MCP_TOOLS = ['create_payment', 'get_payment'] as const;

export const INVALID_TOKEN_CODE = 'invalid_token';
export const INVALID_TOKEN_MESSAGE = 'Токен MCP недействителен';
export const MCP_TOKEN_INVALID_CODE = 'invalid_mcp_token';
export const MCP_TOKEN_INVALID_MESSAGE = 'Укажите токен MCP';
export const MCP_TOOLS_MISSING_CODE = 'mcp_tools_missing';
export const MCP_TOOLS_MISSING_MESSAGE = 'MCP-сервер не отдал инструменты платежа';
export const YOOKASSA_UNAVAILABLE_CODE = 'yookassa_unavailable';
export const YOOKASSA_UNAVAILABLE_MESSAGE = 'ЮKassa не ответила';

export const YOOKASSA_CHANGED_EVENT = 'yookassa-changed';
export const YOOKASSA_EVENTS_PATH = '/yookassa/events';

export interface VerifyYooKassaRequest {
  mcpToken: string;
}

export interface VerifyYooKassaResponse {
  tokenMask: string;
  tools: string[];
}

export interface YooKassaView {
  status: YooKassaConnectionStatus;
  tokenMask: string;
}

export interface YooKassaChangedEvent {
  status: YooKassaConnectionStatus;
}

export function emptyYooKassaView(): YooKassaView {
  return {
    status: 'empty',
    tokenMask: '',
  };
}

/** Маска оставляет края токена и скрывает середину. Короткий токен скрывается целиком. */
export function maskMcpToken(token: string): string {
  if (token.length <= 8) return '****';
  return `${token.slice(0, 4)}****${token.slice(-4)}`;
}

export function hasPaymentTools(tools: readonly string[]): boolean {
  return REQUIRED_MCP_TOOLS.every((name) => tools.includes(name));
}

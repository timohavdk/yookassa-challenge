/** Единственный вызов MCP с бэкенда идёт в агента. Агент говорит с mcp.yookassa.ru. */

export interface YooKassaMcp {
  listTools(token: string): Promise<string[]>;
  callTool(token: string, name: string, args: Record<string, unknown>): Promise<Record<string, unknown>>;
}

export class McpUnauthorized extends Error {
  constructor() {
    super('mcp unauthorized');
    this.name = 'McpUnauthorized';
  }
}

export class McpCallFailed extends Error {
  constructor() {
    super('mcp call failed');
    this.name = 'McpCallFailed';
  }
}

export const YOOKASSA_MCP = Symbol('YOOKASSA_MCP');

import { McpCallFailed, McpUnauthorized, YooKassaMcp } from '../application/yookassa-mcp';

/**
 * Прокси к MCP-клиенту агента. Токен уходит только в заголовке и не попадает в тело и в текст ошибки.
 */
export class HttpAgentMcp implements YooKassaMcp {
  constructor(
    private readonly agentUrl: string,
    private readonly serviceToken: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async listTools(token: string, businessId: string): Promise<string[]> {
    const body = await this.post('/v1/mcp/tools/list', token, businessId, {});
    const tools = body.tools;
    if (!Array.isArray(tools) || tools.some((name) => typeof name !== 'string')) {
      throw new McpCallFailed();
    }
    return tools as string[];
  }

  async callTool(
    token: string,
    name: string,
    args: Record<string, unknown>,
    businessId: string,
  ): Promise<Record<string, unknown>> {
    const body = await this.post('/v1/mcp/tools/call', token, businessId, { name, arguments: args });
    const data = body.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new McpCallFailed();
    return data as Record<string, unknown>;
  }

  private async post(
    path: string,
    token: string,
    businessId: string,
    payload: unknown,
  ): Promise<Record<string, unknown>> {
    if (!this.agentUrl) throw new McpCallFailed();
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.agentUrl}${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.serviceToken}`,
          'Content-Type': 'application/json',
          'X-Business-Id': businessId,
          'X-YooKassa-Mcp-Token': token,
        },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new McpCallFailed();
    }
    const parsed: unknown = await response.json().catch(() => null);
    const record = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
    if (response.status === 401) throw new McpUnauthorized();
    if (!response.ok) {
      const message = typeof record?.message === 'string' ? record.message : '';
      throw new McpCallFailed(message && !message.includes(token) ? message : 'mcp call failed');
    }
    if (!record) throw new McpCallFailed();
    return record;
  }
}

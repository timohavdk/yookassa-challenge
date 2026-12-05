import { HttpAgentMcp } from './http-agent-mcp';
import { McpCallFailed, McpUnauthorized } from '../application/yookassa-mcp';

const TOKEN = 'test_SuperSecretKeyValue1234';
const BUSINESS = '11111111-1111-4111-8111-111111111111';

describe('HttpAgentMcp', () => {
  it('asks the agent to list tools and does not put the MCP token in the body', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seen.push({ url, init: init ?? {} });
      return new Response(JSON.stringify({ tools: ['create_payment', 'get_payment'] }), { status: 200 });
    }) as typeof fetch;
    const tools = await new HttpAgentMcp('http://agent.test', 'service-token', fetchImpl).listTools(TOKEN, BUSINESS);
    expect(tools).toEqual(['create_payment', 'get_payment']);
    const headers = seen[0]?.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer service-token');
    expect(headers['X-Business-Id']).toBe(BUSINESS);
    expect(headers['X-YooKassa-Mcp-Token']).toBe(TOKEN);
    expect(seen[0]?.init.body).not.toContain(TOKEN);
    expect(seen[0]?.url).toBe('http://agent.test/v1/mcp/tools/list');
  });

  it('maps an unauthorized agent response and a network failure', async () => {
    const unauthorized = (async () => new Response('{}', { status: 401 })) as typeof fetch;
    await expect(new HttpAgentMcp('http://agent.test', 'service-token', unauthorized).callTool(TOKEN, 'get_payment', { id: 'pay_1' }, BUSINESS))
      .rejects.toBeInstanceOf(McpUnauthorized);
    const down = (async () => {
      throw new Error(`connect ${TOKEN}`);
    }) as typeof fetch;
    await expect(new HttpAgentMcp('http://agent.test', 'service-token', down).listTools(TOKEN, BUSINESS))
      .rejects.toBeInstanceOf(McpCallFailed);
  });
});

import { McpCallFailed, McpUnauthorized, YooKassaMcp } from '../src/yookassa/application/yookassa-mcp';
import { StoredYooKassaConnection, YooKassaRepository } from '../src/yookassa/application/yookassa-repository';

const PAYMENT_TOOLS = ['create_payment', 'get_payment', 'get_refund', 'get_refunds_list', 'get_payments_list'];

export class FakeYooKassaMcp implements YooKassaMcp {
  readonly calls: string[] = [];
  private readonly tokens = new Set<string>();
  unauthorized = false;
  down = false;
  tools = PAYMENT_TOOLS;

  allow(token: string): void {
    this.tokens.add(token);
  }

  async listTools(token: string, _businessId: string): Promise<string[]> {
    this.calls.push('tools/list');
    this.assertToken(token);
    return this.tools;
  }

  async callTool(
    token: string,
    name: string,
    args: Record<string, unknown>,
    _businessId: string,
  ): Promise<Record<string, unknown>> {
    this.calls.push(name);
    this.assertToken(token);
    if (name === 'create_payment') {
      return {
        id: 'pay_1',
        status: 'pending',
        confirmation_url: 'https://yookassa.ru/checkout/pay_1',
        description: args.description,
      };
    }
    if (name === 'get_payment') {
      return { id: String(args.id ?? ''), status: 'succeeded' };
    }
    return { items: [] };
  }

  private assertToken(token: string): void {
    if (this.down) throw new McpCallFailed();
    if (this.unauthorized || !this.tokens.has(token)) throw new McpUnauthorized();
  }
}

export class MemoryYooKassaShops implements YooKassaRepository {
  rows: StoredYooKassaConnection[] = [];

  async findByBusinessId(businessId: string): Promise<StoredYooKassaConnection | null> {
    return this.rows.find((row) => row.businessId === businessId) ?? null;
  }

  async save(connection: StoredYooKassaConnection): Promise<void> {
    const index = this.rows.findIndex((row) => row.businessId === connection.businessId);
    if (index >= 0) this.rows[index] = connection;
    else this.rows.push(connection);
  }
}

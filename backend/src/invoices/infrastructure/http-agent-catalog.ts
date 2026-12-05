import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../../config/app-config';
import { AgentCatalogClient } from '../application/catalog-source';
import { IntentName, OrderCommand } from '../domain/order-intent';

/** Поиск позиций у сервиса агента. Цены из ответа не используются: их подставляет каталог. */
@Injectable()
export class HttpAgentCatalog implements AgentCatalogClient {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async search(businessId: string, query: string): Promise<{ id: string; price?: string }[] | null> {
    if (!this.config.agentUrl) return null;
    try {
      const response = await fetch(`${this.config.agentUrl}/v1/catalog/search`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.config.agentServiceToken}`,
          'x-business-id': businessId,
        },
        body: JSON.stringify({ query }),
        signal: AbortSignal.timeout(1500),
      });
      if (!response.ok) return null;
      const body = await response.json() as { items?: unknown };
      if (!Array.isArray(body.items)) return null;
      return body.items.flatMap((item) => {
        if (!item || typeof item !== 'object') return [];
        const record = item as { id?: unknown; price?: unknown };
        if (typeof record.id !== 'string' || !record.id) return [];
        return [{ id: record.id, price: typeof record.price === 'string' ? record.price : undefined }];
      });
    } catch {
      return null;
    }
  }

  async interpret(businessId: string, input: {
    entrepreneurText: string;
    clientText: string;
    names: string[];
  }): Promise<OrderCommand | null> {
    if (!this.config.agentUrl) return null;
    try {
      const response = await fetch(`${this.config.agentUrl}/v1/intent`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.config.agentServiceToken}`,
          'x-business-id': businessId,
        },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) return null;
      return readCommand(await response.json());
    } catch {
      return null;
    }
  }
}

const INTENTS: readonly IntentName[] = ['build', 'issue', 'replace', 'new', 'remove', 'payment', 'refund', 'clarify'];

function readCommand(payload: unknown): OrderCommand | null {
  if (!payload || typeof payload !== 'object') return null;
  const body = payload as { intent?: unknown; items?: unknown };
  if (typeof body.intent !== 'string' || !INTENTS.includes(body.intent as IntentName)) return null;
  const items = Array.isArray(body.items)
    ? body.items.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const row = item as { name?: unknown; days?: unknown };
      if (typeof row.name !== 'string' || !row.name.trim()) return [];
      const days = typeof row.days === 'number' && row.days > 0 ? Math.round(row.days) : null;
      return [{ name: row.name.trim(), days }];
    })
    : [];
  return { intent: body.intent as IntentName, items };
}

import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../../config/app-config';
import { AgentCatalogClient } from '../application/catalog-source';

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
}

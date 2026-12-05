import { Inject, Injectable } from '@nestjs/common';
import { CONTEXT_REPOSITORY, ContextRepository } from '../../business/application/context-repository';
import {
  EMPTY_CATALOG_NOTICE,
  NO_READY_CONTEXT_NOTICE,
  STALE_CONTEXT_NOTICE,
  CatalogMatch,
} from '../contract';
import { OrderCommand } from '../domain/order-intent';
import { CatalogRow, matchesFromAgent } from '../domain/search-catalog';
import { asMoney } from '../domain/quote';

export interface ReadyCatalog {
  items: CatalogRow[];
  description: string;
  notices: string[];
}

export interface AgentCatalogClient {
  /** null — сервис агента недоступен, бэкенд ищет сам. */
  search(businessId: string, query: string): Promise<{ id: string; price?: string }[] | null>;
  /** null — модель недоступна, команда читается на бэкенде. */
  interpret(businessId: string, input: {
    entrepreneurText: string;
    clientText: string;
    names: string[];
  }): Promise<OrderCommand | null>;
}

export interface CatalogSource {
  load(businessId: string): Promise<ReadyCatalog>;
  search(businessId: string, query: string): Promise<CatalogMatch[]>;
  interpret(businessId: string, input: {
    entrepreneurText: string;
    clientText: string;
    names: string[];
  }): Promise<OrderCommand | null>;
}

export const CATALOG_SOURCE = Symbol('CATALOG_SOURCE');
export const AGENT_CATALOG = Symbol('AGENT_CATALOG');

@Injectable()
export class ReadyCatalogSource implements CatalogSource {
  constructor(
    @Inject(CONTEXT_REPOSITORY) private readonly contexts: ContextRepository,
    @Inject(AGENT_CATALOG) private readonly agent: AgentCatalogClient,
  ) {}

  async load(businessId: string): Promise<ReadyCatalog> {
    const [latest, ready] = await Promise.all([
      this.contexts.findLatest(businessId),
      this.contexts.findLatestReady(businessId),
    ]);
    if (!ready) return { items: [], description: '', notices: [NO_READY_CONTEXT_NOTICE] };
    const notices: string[] = [];
    if (latest && latest.status === 'indexing' && latest.version > ready.version) {
      notices.push(STALE_CONTEXT_NOTICE);
    }
    const items = ready.catalog.flatMap((item) => {
      const price = asMoney(String(item.price));
      if (!price) return [];
      return [{
        id: item.id,
        name: item.name,
        description: item.description,
        type: item.type,
        price,
        vatRate: item.vatRate,
      }];
    });
    if (!items.length) notices.push(EMPTY_CATALOG_NOTICE);
    return { items, description: ready.description, notices };
  }

  async search(businessId: string, query: string): Promise<CatalogMatch[]> {
    const ready = await this.load(businessId);
    const remote = await this.agent.search(businessId, query);
    return matchesFromAgent(ready.items, remote, query);
  }

  async interpret(businessId: string, input: {
    entrepreneurText: string;
    clientText: string;
    names: string[];
  }): Promise<OrderCommand | null> {
    return this.agent.interpret(businessId, input);
  }
}

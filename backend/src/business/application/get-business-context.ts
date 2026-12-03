import { Inject, Injectable } from '@nestjs/common';
import { BusinessContextView, CatalogItemView, emptyContextView } from '../contract';
import { CONTEXT_REPOSITORY, ContextRepository } from './context-repository';

@Injectable()
export class GetBusinessContext {
  constructor(@Inject(CONTEXT_REPOSITORY) private readonly contexts: ContextRepository) {}

  async execute(businessId: string): Promise<BusinessContextView> {
    const latest = await this.contexts.findLatest(businessId);
    if (!latest) return emptyContextView();
    const ready = await this.contexts.findLatestReady(businessId);
    return {
      status: latest.status,
      version: latest.version,
      readyVersion: ready?.version ?? null,
      name: latest.name,
      description: latest.description,
      catalog: latest.catalog.map(copyItem),
    };
  }

  /** Событие «контекст готов» только когда последняя версия уже проиндексирована. */
  async readySignal(businessId: string): Promise<{ status: 'ready'; version: number } | null> {
    const latest = await this.contexts.findLatest(businessId);
    if (!latest || latest.status !== 'ready') return null;
    return { status: 'ready', version: latest.version };
  }
}

function copyItem(item: CatalogItemView): CatalogItemView {
  return { ...item };
}

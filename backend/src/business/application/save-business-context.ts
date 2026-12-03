import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ApiException } from '../../common/api.exception';
import {
  CatalogItemInput,
  SaveBusinessContextRequest,
  SaveBusinessContextResponse,
  catalogItemIssues,
  interpretCatalogFields,
  isCatalogItemInput,
} from '../contract';
import {
  CONTEXT_PUBLISHER,
  CONTEXT_REPOSITORY,
  INDEXING_QUEUE,
  ContextPublisher,
  ContextRepository,
  IndexingJobs,
} from './context-repository';

@Injectable()
export class SaveBusinessContext {
  constructor(
    @Inject(CONTEXT_REPOSITORY) private readonly contexts: ContextRepository,
    @Inject(INDEXING_QUEUE) private readonly queue: IndexingJobs,
    @Inject(CONTEXT_PUBLISHER) private readonly publisher: ContextPublisher,
  ) {}

  async execute(businessId: string, body: unknown): Promise<SaveBusinessContextResponse> {
    const input = parseSaveRequest(body);
    const version = await this.contexts.nextVersionNumber(businessId);
    const id = randomUUID();
    await this.contexts.insertVersion({
      id,
      businessId,
      version,
      name: input.name,
      description: input.description,
      status: 'indexing',
      catalog: input.catalog.map((item) => ({ ...item, id: randomUUID() })),
      chunks: [],
    });
    this.queue.enqueue(id);
    await this.publisher.publish(businessId, await this.contexts.list(businessId));
    return { status: 'indexing', version };
  }
}

function parseSaveRequest(body: unknown): SaveBusinessContextRequest {
  if (!isRecord(body)) {
    throw new ApiException(422, 'context_invalid', 'Заполните информацию о бизнесе');
  }
  const name = readString(body.name);
  const description = readString(body.description);
  if (!name.trim()) {
    throw new ApiException(422, 'context_invalid', 'Укажите название');
  }
  if (!Array.isArray(body.catalog)) {
    throw new ApiException(422, 'catalog_invalid', 'В каталоге есть строки с ошибками');
  }
  const catalog: CatalogItemInput[] = [];
  const rowErrors: { line: number; errors: string[] }[] = [];
  body.catalog.forEach((entry, index) => {
    const raw = isRecord(entry) ? entry : {};
    const interpreted = interpretCatalogFields({
      name: readString(raw.name),
      description: readString(raw.description),
      type: readString(raw.type),
      price: readPrice(raw.price),
      vatRate: readString(raw.vatRate),
    });
    const errors = catalogItemIssues(interpreted).map((issue) => issue.message);
    if (errors.length || !isCatalogItemInput(interpreted)) {
      rowErrors.push({ line: index + 1, errors });
      return;
    }
    catalog.push(interpreted);
  });
  if (rowErrors.length) {
    throw new ApiException(422, 'catalog_invalid', 'В каталоге есть строки с ошибками', { rows: rowErrors });
  }
  return {
    name: name.trim(),
    description: description.trim(),
    catalog,
  };
}

function readPrice(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return readString(value);
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

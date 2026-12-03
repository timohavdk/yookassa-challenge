import { randomUUID } from 'crypto';
import { ApiException } from '../../common/api.exception';
import { CatalogItemInput } from '../contract';
import { embedText } from '../domain/embed-text';
import { DeterministicEmbedder } from '../domain/deterministic-embedder';
import {
  ContextEventBus,
  ContextPublisher,
  ContextRepository,
  IndexingJobs,
  StoredContextVersion,
  StoredChunk,
} from './context-repository';
import { GetBusinessContext } from './get-business-context';
import { IndexContext } from './index-context';
import { SaveBusinessContext } from './save-business-context';

interface IssuedLine {
  id: string;
  businessId: string;
  invoiceId: string;
  name: string;
  price: string;
}

class MemoryContextStore implements ContextRepository {
  versions: StoredContextVersion[] = [];
  invoiceLines: IssuedLine[] = [];

  async nextVersionNumber(businessId: string): Promise<number> {
    const numbers = this.versions.filter((version) => version.businessId === businessId).map((version) => version.version);
    return (numbers.length ? Math.max(...numbers) : 0) + 1;
  }

  async insertVersion(version: StoredContextVersion): Promise<void> {
    this.versions.push(cloneVersion(version));
  }

  async findVersion(id: string): Promise<StoredContextVersion | null> {
    const found = this.versions.find((version) => version.id === id);
    return found ? cloneVersion(found) : null;
  }

  async findLatest(businessId: string): Promise<StoredContextVersion | null> {
    const found = this.versions
      .filter((version) => version.businessId === businessId)
      .sort((left, right) => right.version - left.version)[0];
    return found ? cloneVersion(found) : null;
  }

  async findLatestReady(businessId: string, beforeVersion?: number): Promise<StoredContextVersion | null> {
    const found = this.versions
      .filter((version) => version.businessId === businessId && version.status === 'ready')
      .filter((version) => beforeVersion === undefined || version.version < beforeVersion)
      .sort((left, right) => right.version - left.version)[0];
    return found ? cloneVersion(found) : null;
  }

  async completeIndexing(versionId: string, chunks: StoredChunk[]): Promise<void> {
    const version = this.versions.find((item) => item.id === versionId);
    if (!version) return;
    version.status = 'ready';
    version.chunks = chunks.map((chunk) => ({ ...chunk, vector: [...chunk.vector] }));
  }

  async hasReady(businessId: string): Promise<boolean> {
    return this.versions.some((version) => version.businessId === businessId && version.status === 'ready');
  }

  async list(businessId: string): Promise<StoredContextVersion[]> {
    return this.versions
      .filter((version) => version.businessId === businessId)
      .sort((left, right) => left.version - right.version)
      .map((version) => cloneVersion(version));
  }
}

class CountingEmbedder extends DeterministicEmbedder {
  readonly calls: string[] = [];

  override embed(text: string): number[] {
    this.calls.push(text);
    return embedText(text);
  }
}

function cloneVersion(version: StoredContextVersion): StoredContextVersion {
  return {
    ...version,
    catalog: version.catalog.map((item) => ({ ...item })),
    chunks: version.chunks.map((chunk) => ({ ...chunk, vector: [...chunk.vector] })),
  };
}

const cake: CatalogItemInput = {
  name: 'Медовик',
  description: 'Торт',
  type: 'product',
  price: '2500.00',
  vatRate: '20',
};

function payload(catalog: CatalogItemInput[] = [cake], name = 'Пекарня Север') {
  return {
    name,
    description: 'Торты на заказ',
    catalog,
  };
}

describe('SaveBusinessContext', () => {
  const businessId = randomUUID();
  let store: MemoryContextStore;
  let events: ContextReadyLog;
  let queue: MemoryQueue;
  let save: SaveBusinessContext;
  let index: IndexContext;
  let embedder: CountingEmbedder;
  let published: RecordingPublisher;

  beforeEach(() => {
    store = new MemoryContextStore();
    events = new ContextReadyLog();
    embedder = new CountingEmbedder();
    published = new RecordingPublisher();
    index = new IndexContext(store, events, embedder, published);
    queue = new MemoryQueue();
    save = new SaveBusinessContext(store, queue, published);
  });

  it('stores a new indexing version and leaves issued invoice lines untouched', async () => {
    store.invoiceLines.push({
      id: randomUUID(),
      businessId,
      invoiceId: randomUUID(),
      name: 'Медовик',
      price: '1000.00',
    });

    const saved = await save.execute(businessId, payload());

    expect(saved).toEqual({ status: 'indexing', version: 1 });
    expect(queue.ids).toHaveLength(1);
    expect(store.versions[0]?.status).toBe('indexing');
    expect(store.invoiceLines).toEqual([
      expect.objectContaining({ name: 'Медовик', price: '1000.00' }),
    ]);

    await index.execute(queue.ids[0] ?? '');

    expect(store.versions[0]?.status).toBe('ready');
    expect(store.versions[0]?.chunks.length).toBe(2);
    expect(store.versions[0]?.chunks[0]?.vector).toHaveLength(32);
    expect(store.versions[0]?.chunks.map((chunk) => chunk.text).join('\n')).toContain('Пекарня Север');
    expect(store.versions[0]?.chunks.map((chunk) => chunk.text).join('\n')).toContain('Медовик');
    expect(store.versions[0]?.chunks.map((chunk) => chunk.text).join('\n')).toContain('2500.00');
    expect(store.versions[0]?.chunks.map((chunk) => chunk.text).join('\n')).toContain('ID:');
    expect(store.versions[0]?.chunks.map((chunk) => chunk.text).join('\n')).toContain('Цена: 2500.00.');
    expect(events.published).toEqual([{ businessId, event: { status: 'ready', version: 1 } }]);
    expect(published.businessIds).toEqual([businessId, businessId]);
    expect(published.lastVersions[0]?.status).toBe('ready');
    expect(published.lastVersions[0]?.catalog[0]?.name).toBe('Медовик');
    expect(store.invoiceLines[0]?.price).toBe('1000.00');
  });

  it('reembeds only changed chunks and keeps the previous ready version', async () => {
    await save.execute(businessId, payload());
    await index.execute(queue.ids[0] ?? '');
    const profileVector = store.versions[0]?.chunks.find((chunk) => chunk.key === 'profile')?.vector;
    embedder.calls.length = 0;

    const second = await save.execute(businessId, payload([{ ...cake, price: '2700.00' }]));
    expect(second).toEqual({ status: 'indexing', version: 2 });
    const readyWhileIndexing = await store.findLatestReady(businessId);
    expect(readyWhileIndexing?.version).toBe(1);
    expect(readyWhileIndexing?.catalog[0]?.price).toBe('2500.00');

    await index.execute(queue.ids[1] ?? '');

    expect(embedder.calls).toHaveLength(1);
    expect(embedder.calls[0]).toContain('2700.00');
    const updatedProfile = store.versions[1]?.chunks.find((chunk) => chunk.key === 'profile')?.vector;
    expect(updatedProfile).toEqual(profileVector);
    expect(store.versions[0]?.catalog[0]?.price).toBe('2500.00');
    expect(store.versions[0]?.status).toBe('ready');
    expect(store.invoiceLines).toEqual([]);
  });

  it('allows an empty catalog and rejects a row that is still broken', async () => {
    const saved = await save.execute(businessId, payload([]));
    expect(saved.status).toBe('indexing');
    expect(store.versions[0]?.catalog).toEqual([]);

    await expect(
      save.execute(businessId, payload([{ ...cake, price: '' }])),
    ).rejects.toBeInstanceOf(ApiException);
    expect(store.versions).toHaveLength(1);
  });

  it('reports indexing until the latest version is ready', async () => {
    await save.execute(businessId, payload());
    await index.execute(queue.ids[0] ?? '');
    await save.execute(businessId, payload([{ ...cake, name: 'Наполеон', price: '900.00' }]));
    const view = await new GetBusinessContext(store).execute(businessId);
    expect(view.status).toBe('indexing');
    expect(view.version).toBe(2);
    expect(view.readyVersion).toBe(1);
    expect(view.catalog[0]?.name).toBe('Наполеон');
    expect(view).not.toHaveProperty('activityField');
    expect(view).not.toHaveProperty('terms');
    expect(view.catalog[0]).not.toHaveProperty('unit');
    expect(await new GetBusinessContext(store).readySignal(businessId)).toBeNull();
  });

  it('ignores removed business and catalog fields from an older payload', async () => {
    const saved = await save.execute(businessId, {
      name: 'Пекарня Север',
      activityField: 'выпечка',
      description: 'Торты на заказ',
      terms: { deadlines: '3 дня', prepayment: '50%', discounts: 'нет' },
      catalog: [{ ...cake, unit: 'шт' }],
    });
    expect(saved).toEqual({ status: 'indexing', version: 1 });
    expect(store.versions[0]).not.toHaveProperty('activityField');
    expect(store.versions[0]).not.toHaveProperty('terms');
    expect(store.versions[0]?.catalog[0]).toMatchObject({
      name: 'Медовик',
      price: '2500.00',
      vatRate: '20',
    });
    expect(store.versions[0]?.catalog[0]).not.toHaveProperty('unit');

    await index.execute(queue.ids[0] ?? '');
    const text = store.versions[0]?.chunks.map((chunk) => chunk.text).join('\n') ?? '';
    expect(text).toContain('Бизнес: Пекарня Север');
    expect(text).toContain('Описание: Торты на заказ');
    expect(text).toContain('Цена: 2500.00.');
    expect(text).not.toMatch(/Сфера|Сроки|Предоплата|Скидки|выпечка|шт/);
  });
});

class MemoryQueue implements IndexingJobs {
  readonly ids: string[] = [];

  enqueue(versionId: string): void {
    this.ids.push(versionId);
  }
}

class RecordingPublisher implements ContextPublisher {
  readonly businessIds: string[] = [];
  lastVersions: StoredContextVersion[] = [];

  async publish(businessId: string, versions: StoredContextVersion[]): Promise<void> {
    this.businessIds.push(businessId);
    this.lastVersions = versions;
  }
}

class ContextReadyLog implements ContextEventBus {
  readonly published: { businessId: string; event: { status: 'ready'; version: number } }[] = [];

  publish(businessId: string, event: { status: 'ready'; version: number }): void {
    this.published.push({ businessId, event });
  }
}

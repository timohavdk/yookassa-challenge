import { CatalogItemInput, ContextStatus } from '../contract';

export interface StoredCatalogItem extends CatalogItemInput {
  id: string;
}

export interface StoredChunk {
  key: string;
  text: string;
  vector: number[];
}

export interface StoredContextVersion {
  id: string;
  businessId: string;
  version: number;
  name: string;
  description: string;
  status: ContextStatus;
  catalog: StoredCatalogItem[];
  chunks: StoredChunk[];
}

export interface ContextRepository {
  nextVersionNumber(businessId: string): Promise<number>;
  insertVersion(version: StoredContextVersion): Promise<void>;
  findVersion(id: string): Promise<StoredContextVersion | null>;
  findLatest(businessId: string): Promise<StoredContextVersion | null>;
  findLatestReady(businessId: string, beforeVersion?: number): Promise<StoredContextVersion | null>;
  completeIndexing(versionId: string, chunks: StoredChunk[]): Promise<void>;
  hasReady(businessId: string): Promise<boolean>;
  list(businessId: string): Promise<StoredContextVersion[]>;
}

export interface ContextPublisher {
  publish(businessId: string, versions: StoredContextVersion[]): Promise<void>;
}

export interface ContextEventBus {
  publish(businessId: string, event: { status: 'ready'; version: number }): void;
}

export interface IndexingJobs {
  enqueue(versionId: string): void;
}

export const CONTEXT_REPOSITORY = Symbol('CONTEXT_REPOSITORY');
export const CONTEXT_EVENTS = Symbol('CONTEXT_EVENTS');
export const INDEXING_QUEUE = Symbol('INDEXING_QUEUE');
export const CONTEXT_PUBLISHER = Symbol('CONTEXT_PUBLISHER');

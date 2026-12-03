import { Inject, Injectable } from '@nestjs/common';
import { buildContextChunks } from '../domain/chunks';
import { DeterministicEmbedder } from '../domain/deterministic-embedder';
import {
  CONTEXT_EVENTS,
  CONTEXT_PUBLISHER,
  CONTEXT_REPOSITORY,
  ContextEventBus,
  ContextPublisher,
  ContextRepository,
  StoredChunk,
} from './context-repository';

@Injectable()
export class IndexContext {
  constructor(
    @Inject(CONTEXT_REPOSITORY) private readonly contexts: ContextRepository,
    @Inject(CONTEXT_EVENTS) private readonly events: ContextEventBus,
    private readonly embedder: DeterministicEmbedder,
    @Inject(CONTEXT_PUBLISHER) private readonly publisher: ContextPublisher,
  ) {}

  async execute(versionId: string): Promise<void> {
    const version = await this.contexts.findVersion(versionId);
    if (!version || version.status === 'ready') return;

    const previous = await this.contexts.findLatestReady(version.businessId, version.version);
    const drafts = buildContextChunks(version);
    const chunks: StoredChunk[] = drafts.map((draft) => {
      const unchanged = previous?.chunks.find((chunk) => chunk.key === draft.key && chunk.text === draft.text);
      const vector = unchanged ? [...unchanged.vector] : this.embedder.embed(draft.text);
      return { key: draft.key, text: draft.text, vector };
    });
    await this.contexts.completeIndexing(versionId, chunks);
    this.events.publish(version.businessId, { status: 'ready', version: version.version });
    await this.publisher.publish(version.businessId, await this.contexts.list(version.businessId));
  }
}

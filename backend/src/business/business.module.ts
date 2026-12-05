import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { BusinessOrm } from '../auth/infrastructure/persistence/business.orm-entity';
import { ContextEvents } from './application/context-events';
import { CONTEXT_EVENTS, CONTEXT_PUBLISHER, CONTEXT_REPOSITORY, INDEXING_QUEUE } from './application/context-repository';
import { GetBusinessContext } from './application/get-business-context';
import { IndexContext } from './application/index-context';
import { IndexingQueue } from './application/indexing-queue';
import { PreviewCatalogImport } from './application/preview-catalog-import';
import { SaveBusinessContext } from './application/save-business-context';
import { BusinessLookup } from './business-lookup';
import { BusinessContextController } from './http/business-context.controller';
import { CatalogImportController } from './http/catalog-import.controller';
import { CatalogItemOrm } from './infrastructure/persistence/catalog-item.orm-entity';
import { ContextChunkOrm } from './infrastructure/persistence/context-chunk.orm-entity';
import { ContextVersionOrm } from './infrastructure/persistence/context-version.orm-entity';
import { IssuedInvoiceLineOrm } from './infrastructure/persistence/issued-invoice-line.orm-entity';
import { HttpAgentContextPublisher } from './infrastructure/agent-context-publisher';
import { TypeOrmContextStore } from './infrastructure/typeorm-context-store';
import { DeterministicEmbedder } from './domain/deterministic-embedder';
import { ReadyContextQuery } from './ready-context.query';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      BusinessOrm,
      ContextVersionOrm,
      CatalogItemOrm,
      ContextChunkOrm,
      IssuedInvoiceLineOrm,
    ]),
  ],
  controllers: [BusinessContextController, CatalogImportController],
  providers: [
    SaveBusinessContext,
    IndexContext,
    IndexingQueue,
    PreviewCatalogImport,
    GetBusinessContext,
    ContextEvents,
    TypeOrmContextStore,
    DeterministicEmbedder,
    BusinessLookup,
    ReadyContextQuery,
    HttpAgentContextPublisher,
    { provide: CONTEXT_REPOSITORY, useExisting: TypeOrmContextStore },
    { provide: CONTEXT_EVENTS, useExisting: ContextEvents },
    { provide: INDEXING_QUEUE, useExisting: IndexingQueue },
    { provide: CONTEXT_PUBLISHER, useExisting: HttpAgentContextPublisher },
  ],
  exports: [ReadyContextQuery, BusinessLookup, CONTEXT_REPOSITORY],
})
export class BusinessModule {}

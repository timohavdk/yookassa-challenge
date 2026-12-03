import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, LessThan } from 'typeorm';
import { CatalogItemType, VatRate } from '../contract';
import { ContextRepository, StoredChunk, StoredContextVersion } from '../application/context-repository';
import { CatalogItemOrm } from './persistence/catalog-item.orm-entity';
import { ContextChunkOrm } from './persistence/context-chunk.orm-entity';
import { ContextVersionOrm } from './persistence/context-version.orm-entity';

@Injectable()
export class TypeOrmContextStore implements ContextRepository {
  constructor(private readonly dataSource: DataSource) {}

  async nextVersionNumber(businessId: string): Promise<number> {
    const raw = await this.dataSource
      .getRepository(ContextVersionOrm)
      .createQueryBuilder('version')
      .select('MAX(version.version)', 'max')
      .where('version.businessId = :businessId', { businessId })
      .getRawOne<{ max: string | number | null }>();
    return Number(raw?.max ?? 0) + 1;
  }

  async insertVersion(version: StoredContextVersion): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(ContextVersionOrm).save({
        id: version.id,
        businessId: version.businessId,
        version: version.version,
        name: version.name,
        description: version.description,
        status: version.status,
      });
      const items = version.catalog.map((item, position) => ({
        id: item.id,
        versionId: version.id,
        position,
        name: item.name,
        description: item.description,
        type: item.type,
        price: item.price,
        vatRate: item.vatRate,
      }));
      if (items.length) await manager.getRepository(CatalogItemOrm).save(items);
    });
  }

  async findVersion(id: string): Promise<StoredContextVersion | null> {
    const row = await this.dataSource.getRepository(ContextVersionOrm).findOne({ where: { id } });
    if (!row) return null;
    return this.hydrate(row);
  }

  async findLatest(businessId: string): Promise<StoredContextVersion | null> {
    const row = await this.dataSource.getRepository(ContextVersionOrm).findOne({
      where: { businessId },
      order: { version: 'DESC' },
    });
    if (!row) return null;
    return this.hydrate(row);
  }

  async findLatestReady(businessId: string, beforeVersion?: number): Promise<StoredContextVersion | null> {
    const row = await this.dataSource.getRepository(ContextVersionOrm).findOne({
      where: {
        businessId,
        status: 'ready',
        ...(beforeVersion === undefined ? {} : { version: LessThan(beforeVersion) }),
      },
      order: { version: 'DESC' },
    });
    if (!row) return null;
    return this.hydrate(row);
  }

  async completeIndexing(versionId: string, chunks: StoredChunk[]): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(ContextChunkOrm).delete({ versionId });
      if (chunks.length) {
        await manager.getRepository(ContextChunkOrm).save(
          chunks.map((chunk) => ({
            id: randomUUID(),
            versionId,
            chunkKey: chunk.key,
            text: chunk.text,
            vector: chunk.vector,
          })),
        );
      }
      await manager.getRepository(ContextVersionOrm).update({ id: versionId }, { status: 'ready' });
    });
  }

  async hasReady(businessId: string): Promise<boolean> {
    const count = await this.dataSource.getRepository(ContextVersionOrm).count({
      where: { businessId, status: 'ready' },
    });
    return count > 0;
  }

  async list(businessId: string): Promise<StoredContextVersion[]> {
    const rows = await this.dataSource.getRepository(ContextVersionOrm).find({
      where: { businessId },
      order: { version: 'ASC' },
    });
    return Promise.all(rows.map((row) => this.hydrate(row)));
  }

  private async hydrate(row: ContextVersionOrm): Promise<StoredContextVersion> {
    const items = await this.dataSource.getRepository(CatalogItemOrm).find({
      where: { versionId: row.id },
      order: { position: 'ASC' },
    });
    const chunks = await this.dataSource.getRepository(ContextChunkOrm).find({
      where: { versionId: row.id },
    });
    return {
      id: row.id,
      businessId: row.businessId,
      version: row.version,
      name: row.name,
      description: row.description,
      status: row.status === 'ready' ? 'ready' : 'indexing',
      catalog: items.map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description,
        type: item.type as CatalogItemType,
        price: Number(item.price).toFixed(2),
        vatRate: item.vatRate as VatRate,
      })),
      chunks: chunks.map((chunk) => ({
        key: chunk.chunkKey,
        text: chunk.text,
        vector: chunk.vector,
      })),
    };
  }
}

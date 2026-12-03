import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('context_chunks')
export class ContextChunkOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  versionId!: string;

  @Column()
  chunkKey!: string;

  @Column('text')
  text!: string;

  @Column({ type: 'jsonb' })
  vector!: number[];
}

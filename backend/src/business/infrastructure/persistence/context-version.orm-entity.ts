import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('context_versions')
export class ContextVersionOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  businessId!: string;

  @Column('int')
  version!: number;

  @Column()
  name!: string;

  @Column('text')
  description!: string;

  @Column()
  status!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

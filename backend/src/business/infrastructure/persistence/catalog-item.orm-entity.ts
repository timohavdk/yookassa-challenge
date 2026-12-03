import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('catalog_items')
export class CatalogItemOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  versionId!: string;

  @Column('int')
  position!: number;

  @Column()
  name!: string;

  @Column('text')
  description!: string;

  @Column()
  type!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  price!: string;

  @Column()
  vatRate!: string;
}

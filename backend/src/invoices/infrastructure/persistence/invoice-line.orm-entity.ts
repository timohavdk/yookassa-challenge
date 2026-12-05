import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('invoice_lines')
export class InvoiceLineOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  invoiceId!: string;

  @Column('uuid')
  businessId!: string;

  @Column('int')
  position!: number;

  @Column({ type: 'uuid', nullable: true })
  catalogItemId!: string | null;

  @Column()
  name!: string;

  @Column({ type: 'text', default: '' })
  description!: string;

  @Column()
  type!: string;

  @Column({ type: 'numeric', precision: 12, scale: 3 })
  quantity!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  price!: string;

  @Column()
  vatRate!: string;

  @Column({ default: false })
  manual!: boolean;
}

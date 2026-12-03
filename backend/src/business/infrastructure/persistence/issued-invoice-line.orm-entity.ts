import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/**
 * Копия позиции на выставленном счёте.
 * Каталог хранится версиями и при сохранении контекста не переписывает эти строки.
 */
@Entity('issued_invoice_lines')
export class IssuedInvoiceLineOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  businessId!: string;

  @Column('uuid')
  invoiceId!: string;

  @Column()
  name!: string;

  @Column('text')
  description!: string;

  @Column()
  type!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  price!: string;

  @Column()
  unit!: string;

  @Column()
  vatRate!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

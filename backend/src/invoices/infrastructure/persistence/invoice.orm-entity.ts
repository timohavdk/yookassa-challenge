import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('invoices')
export class InvoiceOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  businessId!: string;

  @Column('uuid')
  dialogId!: string;

  @Column()
  status!: string;

  @Column({ default: '' })
  description!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  discount!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  subtotal!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  amount!: string;

  @Column({ default: '' })
  receiptContact!: string;

  @Column({ type: 'uuid', nullable: true })
  replacesInvoiceId!: string | null;

  @Column({ type: 'uuid' })
  idempotencyKey!: string;

  @Column({ type: 'varchar', nullable: true })
  paymentId!: string | null;

  @Column({ type: 'text', nullable: true })
  confirmationUrl!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  expiresAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  checkedAt!: Date | null;

  @Column({ default: false })
  stale!: boolean;

  @Column({ type: 'varchar', nullable: true })
  deliveryFailure!: string | null;

  @Column({ default: false })
  doublePaid!: boolean;

  @Column({ type: 'text', nullable: true })
  paymentError!: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  refundedAmount!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}

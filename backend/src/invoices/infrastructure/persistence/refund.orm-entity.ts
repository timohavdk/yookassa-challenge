import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('refunds')
export class RefundOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  businessId!: string;

  @Column('uuid')
  invoiceId!: string;

  @Column({ default: true })
  full!: boolean;

  @Column({ type: 'text', default: '' })
  reason!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount!: string;

  @Column()
  status!: string;

  @Column({ type: 'uuid' })
  idempotencyKey!: string;

  @Column({ type: 'varchar', nullable: true })
  refundId!: string | null;

  @Column({ type: 'text', nullable: true })
  error!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

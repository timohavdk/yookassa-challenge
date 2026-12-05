import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('refund_lines')
export class RefundLineOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  refundId!: string;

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

import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';
import { CatalogMatch } from '../../contract';

@Entity('agent_sessions')
export class AgentSessionOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  businessId!: string;

  @Column('uuid')
  dialogId!: string;

  @Column({ type: 'varchar', nullable: true })
  mode!: string | null;

  @Column({ type: 'uuid', nullable: true })
  replacesInvoiceId!: string | null;

  @Column({ type: 'jsonb', default: [] })
  selectedMessageIds!: string[];

  @Column({ type: 'jsonb', default: [] })
  matches!: CatalogMatch[];

  @Column({ type: 'text', nullable: true })
  clientQuestion!: string | null;

  @Column({ type: 'text', nullable: true })
  discountHint!: string | null;

  @Column({ default: false })
  pendingChoice!: boolean;

  @Column({ type: 'jsonb', default: [] })
  notices!: string[];

  @Column({ type: 'uuid', nullable: true })
  refundId!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';
import { DeliveryFailure, MessageDirection, MessageMedia, MessageStatus } from '../../contract';

@Entity('dialog_messages')
export class DialogMessageOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  dialogId!: string;

  @Column('uuid')
  businessId!: string;

  @Column({ type: 'varchar', nullable: true })
  updateId!: string | null;

  @Column({ type: 'varchar' })
  direction!: MessageDirection;

  @Column('text')
  text!: string;

  @Column({ type: 'varchar', nullable: true })
  media!: MessageMedia | null;

  @Column({ type: 'varchar', default: 'received' })
  status!: MessageStatus;

  @Column({ type: 'varchar', nullable: true })
  failure!: DeliveryFailure | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  /** Порядок вставки: части одного ответа создаются в одну миллисекунду. */
  @Column({ type: 'bigint', insert: false, update: false, select: false })
  seq!: string;
}

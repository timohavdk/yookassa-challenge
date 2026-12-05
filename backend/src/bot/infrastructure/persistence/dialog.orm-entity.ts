import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('dialogs')
export class DialogOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  businessId!: string;

  @Column('uuid')
  botId!: string;

  @Column()
  chatId!: string;

  @Column({ default: '' })
  clientName!: string;

  @Column({ default: '' })
  clientUsername!: string;

  @Column({ type: 'timestamptz', nullable: true })
  lastMessageAt!: Date | null;

  @Column({ type: 'integer', default: 0 })
  unreadCount!: number;
}

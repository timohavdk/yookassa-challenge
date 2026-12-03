import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('telegram_bots')
export class TelegramBotOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid', { unique: true })
  businessId!: string;

  @Column({ unique: true })
  telegramBotId!: string;

  @Column()
  name!: string;

  @Column()
  username!: string;

  @Column({ type: 'text', nullable: true })
  tokenCiphertext!: string | null;

  @Column({ default: '' })
  tokenMask!: string;

  @Column({ type: 'varchar', nullable: true })
  secretHash!: string | null;

  @Column('text')
  greeting!: string;

  @Column()
  status!: 'connected' | 'disconnected';

  @Column({ type: 'timestamptz', nullable: true })
  connectedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  disconnectedAt!: Date | null;
}

import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('telegram_updates')
export class TelegramUpdateOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  botId!: string;

  @Column()
  updateId!: string;
}

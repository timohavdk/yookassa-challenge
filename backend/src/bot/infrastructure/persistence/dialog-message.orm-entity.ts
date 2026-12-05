import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('dialog_messages')
export class DialogMessageOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  dialogId!: string;

  @Column('uuid')
  businessId!: string;

  @Column()
  updateId!: string;

  @Column()
  direction!: 'in' | 'out';

  @Column('text')
  text!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

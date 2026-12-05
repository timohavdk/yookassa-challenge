import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('agent_messages')
export class AgentMessageOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid')
  sessionId!: string;

  @Column('uuid')
  businessId!: string;

  @Column()
  role!: string;

  @Column('text')
  text!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}

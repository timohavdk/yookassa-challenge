import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('yookassa_connections')
export class YooKassaConnectionOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid', { unique: true })
  businessId!: string;

  @Column('text')
  secretCiphertext!: string;

  @Column()
  secretMask!: string;

  @Column()
  status!: 'connected' | 'disconnected';

  @Column({ type: 'timestamptz' })
  connectedAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  disconnectedAt!: Date | null;
}

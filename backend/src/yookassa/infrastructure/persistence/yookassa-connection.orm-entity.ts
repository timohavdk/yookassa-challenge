import { Column, Entity, PrimaryColumn } from 'typeorm';
import { ShopMode } from '../../contract';

@Entity('yookassa_connections')
export class YooKassaConnectionOrm {
  @PrimaryColumn('uuid')
  id!: string;

  @Column('uuid', { unique: true })
  businessId!: string;

  @Column()
  shopId!: string;

  @Column()
  shopName!: string;

  @Column()
  mode!: ShopMode;

  @Column('text')
  secretCiphertext!: string;

  @Column()
  secretMask!: string;

  @Column()
  receiptsEnabled!: boolean;

  @Column()
  status!: 'connected' | 'disconnected';

  @Column({ type: 'timestamptz' })
  connectedAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  disconnectedAt!: Date | null;
}

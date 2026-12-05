import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StoredYooKassaShop, YooKassaRepository } from '../application/yookassa-repository';
import { YooKassaConnectionOrm } from './persistence/yookassa-connection.orm-entity';

@Injectable()
export class TypeOrmYooKassaStore implements YooKassaRepository {
  constructor(
    @InjectRepository(YooKassaConnectionOrm) private readonly rows: Repository<YooKassaConnectionOrm>,
  ) {}

  findByBusinessId(businessId: string): Promise<StoredYooKassaShop | null> {
    return this.rows.findOne({ where: { businessId } });
  }

  async save(shop: StoredYooKassaShop): Promise<void> {
    await this.rows.save(shop);
  }
}

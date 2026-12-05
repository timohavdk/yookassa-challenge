import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StoredYooKassaConnection, YooKassaRepository } from '../application/yookassa-repository';
import { YooKassaConnectionOrm } from './persistence/yookassa-connection.orm-entity';

@Injectable()
export class TypeOrmYooKassaStore implements YooKassaRepository {
  constructor(
    @InjectRepository(YooKassaConnectionOrm) private readonly rows: Repository<YooKassaConnectionOrm>,
  ) {}

  findByBusinessId(businessId: string): Promise<StoredYooKassaConnection | null> {
    return this.rows.findOne({ where: { businessId } });
  }

  async save(connection: StoredYooKassaConnection): Promise<void> {
    await this.rows.save(connection);
  }
}

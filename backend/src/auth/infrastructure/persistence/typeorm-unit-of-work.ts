import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuthRepositories, UnitOfWork } from '../../application/ports';
import { TypeOrmAuthGateway } from './typeorm-auth-gateway';

@Injectable()
export class TypeOrmUnitOfWork implements UnitOfWork {
  constructor(private readonly dataSource: DataSource) {}

  transaction<T>(work: (repos: AuthRepositories) => Promise<T>): Promise<T> {
    return this.dataSource.transaction((manager) => work(new TypeOrmAuthGateway(manager)));
  }
}

import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { InitAuth1764547200000 } from '../migrations/1764547200000-InitAuth';
import { appConfig } from './load-config';

export default new DataSource({
  type: 'postgres',
  url: appConfig.databaseUrl,
  migrations: [InitAuth1764547200000],
});

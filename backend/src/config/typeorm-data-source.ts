import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { AgentContext1764633600000 } from '../migrations/1764633600000-AgentContext';
import { DropUnusedContextFields1796256000000 } from '../migrations/1796256000000-DropUnusedContextFields';
import { TelegramBot1796684800000 } from '../migrations/1796684800000-TelegramBot';
import { ClientDialogs1796771200000 } from '../migrations/1796771200000-ClientDialogs';
import { Invoices1796944000000 } from '../migrations/1796944000000-Invoices';
import { InitAuth1764547200000 } from '../migrations/1764547200000-InitAuth';
import { appConfig } from './load-config';

export default new DataSource({
  type: 'postgres',
  url: appConfig.databaseUrl,
  migrations: [
    InitAuth1764547200000,
    AgentContext1764633600000,
    DropUnusedContextFields1796256000000,
    TelegramBot1796684800000,
    ClientDialogs1796771200000,
    Invoices1796944000000,
  ],
});

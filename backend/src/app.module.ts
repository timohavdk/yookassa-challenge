import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { resolve } from 'path';
import { AuthModule } from './auth/auth.module';
import { AppConfigModule } from './config/app-config.module';
import { appConfig } from './config/load-config';
import { envSchema } from './config/env.schema';
import { DevMailboxModule } from './dev/dev-mailbox.module';
import { BotModule } from './bot/bot.module';
import { BusinessModule } from './business/business.module';
import { InitAuth1764547200000 } from './migrations/1764547200000-InitAuth';
import { AgentContext1764633600000 } from './migrations/1764633600000-AgentContext';
import { DropUnusedContextFields1796256000000 } from './migrations/1796256000000-DropUnusedContextFields';
import { TelegramBot1796684800000 } from './migrations/1796684800000-TelegramBot';
import { ClientDialogs1796771200000 } from './migrations/1796771200000-ClientDialogs';
import { Invoices1796944000000 } from './migrations/1796944000000-Invoices';
import { YooKassaConnection1797120000000 } from './migrations/1797120000000-YooKassaConnection';
import { YooKassaConnectionShape1797206400000 } from './migrations/1797206400000-YooKassaConnectionShape';
import { YooKassaMcpToken1797292800000 } from './migrations/1797292800000-YooKassaMcpToken';
import { OnboardingModule } from './onboarding/onboarding.module';

@Module({
  imports: [
    AppConfigModule,
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolve(process.cwd(), '.env'),
      validationSchema: envSchema,
      validationOptions: {
        abortEarly: false,
        allowUnknown: true,
        convert: true,
      },
    }),
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: appConfig.databaseUrl,
      autoLoadEntities: true,
      synchronize: false,
      migrations: [
        InitAuth1764547200000,
        AgentContext1764633600000,
        DropUnusedContextFields1796256000000,
        TelegramBot1796684800000,
        ClientDialogs1796771200000,
        Invoices1796944000000,
        YooKassaConnection1797120000000,
        YooKassaConnectionShape1797206400000,
        YooKassaMcpToken1797292800000,
      ],
      migrationsRun: true,
    }),
    AuthModule,
    BusinessModule,
    BotModule,
    OnboardingModule,
    ...(appConfig.devMailbox ? [DevMailboxModule] : []),
  ],
})
export class AppModule {}

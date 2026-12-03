import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { BusinessOrm } from '../auth/infrastructure/persistence/business.orm-entity';
import { BusinessModule } from '../business/business.module';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { BotReadiness } from './application/bot-readiness';
import { BOT_REPOSITORY } from './application/bot-repository';
import { BOT_RUNTIME } from './application/bot-runtime';
import { ConnectBot } from './application/connect-bot';
import { DisconnectBot } from './application/disconnect-bot';
import { GetBot } from './application/get-bot';
import { ReceiveTelegramUpdate } from './application/receive-update';
import { TELEGRAM_CLIENT } from './application/telegram-client';
import { VerifyBot } from './application/verify-bot';
import { BotController } from './http/bot.controller';
import { TelegramWebhookController } from './http/telegram-webhook.controller';
import { SecretBox } from './domain/secret-box';
import { HttpTelegramClient } from './infrastructure/http-telegram-client';
import { DialogMessageOrm } from './infrastructure/persistence/dialog-message.orm-entity';
import { DialogOrm } from './infrastructure/persistence/dialog.orm-entity';
import { TelegramBotOrm } from './infrastructure/persistence/telegram-bot.orm-entity';
import { TelegramUpdateOrm } from './infrastructure/persistence/telegram-update.orm-entity';
import { TypeOrmBotStore } from './infrastructure/typeorm-bot-store';

@Module({
  imports: [
    AuthModule,
    BusinessModule,
    TypeOrmModule.forFeature([
      BusinessOrm,
      TelegramBotOrm,
      DialogOrm,
      DialogMessageOrm,
      TelegramUpdateOrm,
    ]),
  ],
  controllers: [BotController, TelegramWebhookController],
  providers: [
    VerifyBot,
    ConnectBot,
    DisconnectBot,
    GetBot,
    ReceiveTelegramUpdate,
    BotReadiness,
    TypeOrmBotStore,
    {
      provide: SecretBox,
      useFactory: (config: AppConfig) => new SecretBox(Buffer.from(config.secretsKey, 'hex')),
      inject: [APP_CONFIG],
    },
    {
      provide: TELEGRAM_CLIENT,
      useFactory: (config: AppConfig) => new HttpTelegramClient(config.telegramApiBase),
      inject: [APP_CONFIG],
    },
    {
      provide: BOT_RUNTIME,
      useFactory: (config: AppConfig): { webhookBaseUrl: string } => ({
        webhookBaseUrl: config.telegramWebhookBaseUrl,
      }),
      inject: [APP_CONFIG],
    },
    { provide: BOT_REPOSITORY, useExisting: TypeOrmBotStore },
  ],
  exports: [BotReadiness],
})
export class BotModule {}

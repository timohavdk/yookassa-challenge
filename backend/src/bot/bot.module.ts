import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { BusinessModule } from '../business/business.module';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { BotReadiness } from './application/bot-readiness';
import { BOT_REPOSITORY } from './application/bot-repository';
import { BOT_RUNTIME } from './application/bot-runtime';
import { ConnectBot } from './application/connect-bot';
import { DialogEvents } from './application/dialog-events';
import { DIALOG_INVOICES } from './application/dialog-invoices';
import { DIALOG_REPOSITORY } from './application/dialog-repository';
import { DisconnectBot } from './application/disconnect-bot';
import { GetBot } from './application/get-bot';
import { GetDialog } from './application/get-dialog';
import { ListDialogs } from './application/list-dialogs';
import { ReadDialog } from './application/read-dialog';
import { ReceiveTelegramUpdate } from './application/receive-update';
import { SendReply } from './application/send-reply';
import { TELEGRAM_CLIENT } from './application/telegram-client';
import { VerifyBot } from './application/verify-bot';
import { BotController } from './http/bot.controller';
import { DialogsController } from './http/dialogs.controller';
import { TelegramWebhookController } from './http/telegram-webhook.controller';
import { SecretBox } from './domain/secret-box';
import { HttpTelegramClient } from './infrastructure/http-telegram-client';
import { NoDialogInvoices } from './infrastructure/no-dialog-invoices';
import { DialogMessageOrm } from './infrastructure/persistence/dialog-message.orm-entity';
import { DialogOrm } from './infrastructure/persistence/dialog.orm-entity';
import { TelegramBotOrm } from './infrastructure/persistence/telegram-bot.orm-entity';
import { TelegramUpdateOrm } from './infrastructure/persistence/telegram-update.orm-entity';
import { TypeOrmBotStore } from './infrastructure/typeorm-bot-store';
import { TypeOrmDialogStore } from './infrastructure/typeorm-dialog-store';

@Module({
  imports: [
    AuthModule,
    BusinessModule,
    TypeOrmModule.forFeature([
      TelegramBotOrm,
      DialogOrm,
      DialogMessageOrm,
      TelegramUpdateOrm,
    ]),
  ],
  controllers: [BotController, TelegramWebhookController, DialogsController],
  providers: [
    VerifyBot,
    ConnectBot,
    DisconnectBot,
    GetBot,
    ReceiveTelegramUpdate,
    BotReadiness,
    ListDialogs,
    GetDialog,
    ReadDialog,
    SendReply,
    DialogEvents,
    TypeOrmBotStore,
    TypeOrmDialogStore,
    NoDialogInvoices,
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
    { provide: DIALOG_REPOSITORY, useExisting: TypeOrmDialogStore },
    { provide: DIALOG_INVOICES, useExisting: NoDialogInvoices },
  ],
  exports: [BotReadiness],
})
export class BotModule {}

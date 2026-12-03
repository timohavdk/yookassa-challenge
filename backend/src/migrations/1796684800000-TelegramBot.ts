import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Telegram bot connection, dialogs and incoming messages.
 *
 * Rollback / data plan
 * - `down` drops dialog_messages, telegram_updates, dialogs and telegram_bots.
 *   Bot tokens, webhook secrets, dialogs and messages in those tables are deleted.
 *   Users and businesses stay.
 * - Command: `npm run migration:revert`.
 * - Postgres runs this migration in a transaction. A failed `up` rolls back.
 */
export class TelegramBot1796684800000 implements MigrationInterface {
  name = 'TelegramBot1796684800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "telegram_bots" (
        "id" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "telegramBotId" character varying NOT NULL,
        "name" character varying NOT NULL,
        "username" character varying NOT NULL,
        "tokenCiphertext" text,
        "tokenMask" character varying NOT NULL DEFAULT '',
        "secretHash" character varying,
        "greeting" text NOT NULL,
        "status" character varying NOT NULL,
        "connectedAt" TIMESTAMP WITH TIME ZONE,
        "disconnectedAt" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_telegram_bots" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_telegram_bots_business" UNIQUE ("businessId"),
        CONSTRAINT "UQ_telegram_bots_telegram" UNIQUE ("telegramBotId"),
        CONSTRAINT "FK_telegram_bots_business" FOREIGN KEY ("businessId")
          REFERENCES "businesses"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "dialogs" (
        "id" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "botId" uuid NOT NULL,
        "chatId" character varying NOT NULL,
        "clientName" character varying NOT NULL DEFAULT '',
        "clientUsername" character varying NOT NULL DEFAULT '',
        CONSTRAINT "PK_dialogs" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_dialogs_bot_chat" UNIQUE ("botId", "chatId"),
        CONSTRAINT "FK_dialogs_business" FOREIGN KEY ("businessId")
          REFERENCES "businesses"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_dialogs_bot" FOREIGN KEY ("botId")
          REFERENCES "telegram_bots"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_dialogs_business" ON "dialogs" ("businessId")
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "dialog_messages" (
        "id" uuid NOT NULL,
        "dialogId" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "updateId" character varying NOT NULL,
        "direction" character varying NOT NULL,
        "text" text NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_dialog_messages" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_dialog_messages_update_direction" UNIQUE ("dialogId", "updateId", "direction"),
        CONSTRAINT "FK_dialog_messages_dialog" FOREIGN KEY ("dialogId")
          REFERENCES "dialogs"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_dialog_messages_business" FOREIGN KEY ("businessId")
          REFERENCES "businesses"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "telegram_updates" (
        "id" uuid NOT NULL,
        "botId" uuid NOT NULL,
        "updateId" character varying NOT NULL,
        CONSTRAINT "PK_telegram_updates" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_telegram_updates_bot_update" UNIQUE ("botId", "updateId"),
        CONSTRAINT "FK_telegram_updates_bot" FOREIGN KEY ("botId")
          REFERENCES "telegram_bots"("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "dialog_messages"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "telegram_updates"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "dialogs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "telegram_bots"`);
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Dialog list order, unread counters, media placeholders and delivery status of replies.
 *
 * Rollback / data plan
 * - `down` drops lastMessageAt, unreadCount, media, status, failure and seq.
 *   Replies keep their text; their NULL updateId becomes `reply:<id>` so the NOT NULL constraint returns.
 *   Media messages keep only the caption.
 * - Command: `npm run migration:revert`.
 * - Postgres runs this migration in a transaction. A failed `up` rolls back.
 */
export class ClientDialogs1796771200000 implements MigrationInterface {
  name = 'ClientDialogs1796771200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "dialogs"
        ADD COLUMN IF NOT EXISTS "lastMessageAt" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "unreadCount" integer NOT NULL DEFAULT 0
    `);
    await queryRunner.query(`
      ALTER TABLE "dialog_messages"
        ALTER COLUMN "updateId" DROP NOT NULL,
        ADD COLUMN IF NOT EXISTS "media" character varying,
        ADD COLUMN IF NOT EXISTS "status" character varying NOT NULL DEFAULT 'received',
        ADD COLUMN IF NOT EXISTS "failure" character varying,
        ADD COLUMN IF NOT EXISTS "seq" BIGSERIAL
    `);
    await queryRunner.query(`
      UPDATE "dialog_messages" SET "status" = 'delivered' WHERE "direction" = 'out'
    `);
    await queryRunner.query(`
      UPDATE "dialogs" AS d SET
        "lastMessageAt" = m."lastAt",
        "unreadCount" = m."incoming"
      FROM (
        SELECT "dialogId",
          max("createdAt") AS "lastAt",
          count(*) FILTER (WHERE "direction" = 'in')::integer AS "incoming"
        FROM "dialog_messages"
        GROUP BY "dialogId"
      ) AS m
      WHERE m."dialogId" = d."id"
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_dialogs_business_last_message"
        ON "dialogs" ("businessId", "lastMessageAt" DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_dialog_messages_dialog_order"
        ON "dialog_messages" ("dialogId", "createdAt", "seq")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_dialog_messages_dialog_order"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_dialogs_business_last_message"`);
    await queryRunner.query(`
      UPDATE "dialog_messages" SET "updateId" = 'reply:' || "id" WHERE "updateId" IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "dialog_messages"
        DROP COLUMN IF EXISTS "seq",
        DROP COLUMN IF EXISTS "failure",
        DROP COLUMN IF EXISTS "status",
        DROP COLUMN IF EXISTS "media",
        ALTER COLUMN "updateId" SET NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "dialogs"
        DROP COLUMN IF EXISTS "unreadCount",
        DROP COLUMN IF EXISTS "lastMessageAt"
    `);
  }
}

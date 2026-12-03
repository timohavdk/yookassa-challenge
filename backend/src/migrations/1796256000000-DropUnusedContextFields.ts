import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Drops RAG fields that the MVP no longer stores.
 * Existing values in these columns are discarded. Request JSON may still
 * contain the old keys; the application ignores them and does not write them.
 *
 * Rollback
 * - `down` adds the columns back as empty strings. The previous text is not restored.
 * - Command: `npm run migration:revert`.
 * - Postgres runs this migration in a transaction. A failed `up` rolls back.
 */
export class DropUnusedContextFields1796256000000 implements MigrationInterface {
  name = 'DropUnusedContextFields1796256000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "context_versions" DROP COLUMN IF EXISTS "activityField"`);
    await queryRunner.query(`ALTER TABLE "context_versions" DROP COLUMN IF EXISTS "deadlines"`);
    await queryRunner.query(`ALTER TABLE "context_versions" DROP COLUMN IF EXISTS "prepayment"`);
    await queryRunner.query(`ALTER TABLE "context_versions" DROP COLUMN IF EXISTS "discounts"`);
    await queryRunner.query(`ALTER TABLE "catalog_items" DROP COLUMN IF EXISTS "unit"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "context_versions"
        ADD COLUMN IF NOT EXISTS "activityField" character varying NOT NULL DEFAULT ''
    `);
    await queryRunner.query(`ALTER TABLE "context_versions" ALTER COLUMN "activityField" DROP DEFAULT`);
    await queryRunner.query(`
      ALTER TABLE "context_versions" ADD COLUMN IF NOT EXISTS "deadlines" text NOT NULL DEFAULT ''
    `);
    await queryRunner.query(`ALTER TABLE "context_versions" ALTER COLUMN "deadlines" DROP DEFAULT`);
    await queryRunner.query(`
      ALTER TABLE "context_versions" ADD COLUMN IF NOT EXISTS "prepayment" text NOT NULL DEFAULT ''
    `);
    await queryRunner.query(`ALTER TABLE "context_versions" ALTER COLUMN "prepayment" DROP DEFAULT`);
    await queryRunner.query(`
      ALTER TABLE "context_versions" ADD COLUMN IF NOT EXISTS "discounts" text NOT NULL DEFAULT ''
    `);
    await queryRunner.query(`ALTER TABLE "context_versions" ALTER COLUMN "discounts" DROP DEFAULT`);
    await queryRunner.query(`
      ALTER TABLE "catalog_items" ADD COLUMN IF NOT EXISTS "unit" character varying NOT NULL DEFAULT ''
    `);
    await queryRunner.query(`ALTER TABLE "catalog_items" ALTER COLUMN "unit" DROP DEFAULT`);
  }
}

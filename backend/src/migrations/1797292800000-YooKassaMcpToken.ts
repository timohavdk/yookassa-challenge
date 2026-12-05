import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Токен MCP заменяет shopId, секрет API, режим и признак чеков.
 * Старые строки удаляются: это ключ API, а не токен MCP. Платежи в ЮKassa не трогаются.
 */
export class YooKassaMcpToken1797292800000 implements MigrationInterface {
  name = 'YooKassaMcpToken1797292800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "yookassa_connections"`);
    await queryRunner.query(`ALTER TABLE "yookassa_connections" DROP COLUMN IF EXISTS "shopId"`);
    await queryRunner.query(`ALTER TABLE "yookassa_connections" DROP COLUMN IF EXISTS "shopName"`);
    await queryRunner.query(`ALTER TABLE "yookassa_connections" DROP COLUMN IF EXISTS "mode"`);
    await queryRunner.query(`ALTER TABLE "yookassa_connections" DROP COLUMN IF EXISTS "receiptsEnabled"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "yookassa_connections" ADD COLUMN IF NOT EXISTS "shopId" character varying`);
    await queryRunner.query(`ALTER TABLE "yookassa_connections" ADD COLUMN IF NOT EXISTS "shopName" character varying`);
    await queryRunner.query(`ALTER TABLE "yookassa_connections" ADD COLUMN IF NOT EXISTS "mode" character varying`);
    await queryRunner.query(`ALTER TABLE "yookassa_connections" ADD COLUMN IF NOT EXISTS "receiptsEnabled" boolean`);
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Replaces an earlier yookassa_connections shape (secretCipher, sendsReceipts, updatedAt)
 * that CREATE TABLE IF NOT EXISTS would otherwise leave in place.
 * The current shape stores a masked key and connection timestamps.
 * Existing rows in that table are dropped: the shop must be connected again.
 * Payments already created in YooKassa are not touched.
 */
export class YooKassaConnectionShape1797206400000 implements MigrationInterface {
  name = 'YooKassaConnectionShape1797206400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const rows: { column_name: string }[] = await queryRunner.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'yookassa_connections' AND column_name = 'secretCiphertext'
    `);
    if (Array.isArray(rows) && rows.length > 0) return;
    await queryRunner.query(`DROP TABLE IF EXISTS "yookassa_connections"`);
    await queryRunner.query(`
      CREATE TABLE "yookassa_connections" (
        "id" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "shopId" character varying NOT NULL,
        "shopName" character varying NOT NULL,
        "mode" character varying NOT NULL,
        "secretCiphertext" text NOT NULL,
        "secretMask" character varying NOT NULL,
        "receiptsEnabled" boolean NOT NULL,
        "status" character varying NOT NULL,
        "connectedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "disconnectedAt" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_yookassa_connections" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_yookassa_connections_business" UNIQUE ("businessId"),
        CONSTRAINT "FK_yookassa_connections_business" FOREIGN KEY ("businessId")
          REFERENCES "businesses"("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "yookassa_connections"`);
  }
}

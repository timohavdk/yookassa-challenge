import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * YooKassa shop connection: shopId and the encrypted secret key.
 *
 * Rollback / data plan
 * - `down` drops yookassa_connections. Shop ids, masks and encrypted keys in that table are deleted.
 *   Users, businesses, invoices and bots stay. Payments already created in YooKassa stay there.
 * - Command: `npm run migration:revert`.
 * - Postgres runs this migration in a transaction. A failed `up` rolls back.
 */
export class YooKassaConnection1797120000000 implements MigrationInterface {
  name = 'YooKassaConnection1797120000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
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

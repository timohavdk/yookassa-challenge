import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Business context versions, catalog items, embedding chunks, issued invoice line copies.
 *
 * Rollback / data plan
 * - `down` drops context_chunks, catalog_items, issued_invoice_lines, and context_versions.
 *   Saved agent context and invoice line copies in those tables are deleted. Users and businesses stay.
 * - Command: `npm run migration:revert`.
 * - Postgres runs this migration in a transaction. A failed `up` rolls back.
 */
export class AgentContext1764633600000 implements MigrationInterface {
  name = 'AgentContext1764633600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "context_versions" (
        "id" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "version" integer NOT NULL,
        "name" character varying NOT NULL,
        "activityField" character varying NOT NULL,
        "description" text NOT NULL,
        "deadlines" text NOT NULL,
        "prepayment" text NOT NULL,
        "discounts" text NOT NULL,
        "status" character varying NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_context_versions" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_context_versions_business_version" UNIQUE ("businessId", "version"),
        CONSTRAINT "FK_context_versions_business" FOREIGN KEY ("businessId")
          REFERENCES "businesses"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_context_versions_business" ON "context_versions" ("businessId")
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "catalog_items" (
        "id" uuid NOT NULL,
        "versionId" uuid NOT NULL,
        "position" integer NOT NULL,
        "name" character varying NOT NULL,
        "description" text NOT NULL,
        "type" character varying NOT NULL,
        "price" numeric(12,2) NOT NULL,
        "unit" character varying NOT NULL,
        "vatRate" character varying NOT NULL,
        CONSTRAINT "PK_catalog_items" PRIMARY KEY ("id"),
        CONSTRAINT "FK_catalog_items_version" FOREIGN KEY ("versionId")
          REFERENCES "context_versions"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "context_chunks" (
        "id" uuid NOT NULL,
        "versionId" uuid NOT NULL,
        "chunkKey" character varying NOT NULL,
        "text" text NOT NULL,
        "vector" jsonb NOT NULL,
        CONSTRAINT "PK_context_chunks" PRIMARY KEY ("id"),
        CONSTRAINT "FK_context_chunks_version" FOREIGN KEY ("versionId")
          REFERENCES "context_versions"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "issued_invoice_lines" (
        "id" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "invoiceId" uuid NOT NULL,
        "name" character varying NOT NULL,
        "description" text NOT NULL,
        "type" character varying NOT NULL,
        "price" numeric(12,2) NOT NULL,
        "unit" character varying NOT NULL,
        "vatRate" character varying NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_issued_invoice_lines" PRIMARY KEY ("id"),
        CONSTRAINT "FK_issued_invoice_lines_business" FOREIGN KEY ("businessId")
          REFERENCES "businesses"("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "context_chunks"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "catalog_items"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "issued_invoice_lines"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "context_versions"`);
  }
}

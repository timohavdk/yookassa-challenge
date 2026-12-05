import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Invoices, refunds and agent sessions for the client-dialog agent.
 *
 * Rollback / data plan
 * - `down` drops agent messages, sessions, refund lines, refunds, invoice lines and invoices.
 *   Issued invoice line copies in issued_invoice_lines stay: they belong to the catalog history.
 * - Command: `npm run migration:revert`.
 * - Postgres runs this migration in a transaction. A failed `up` rolls back.
 */
export class Invoices1796944000000 implements MigrationInterface {
  name = 'Invoices1796944000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "invoices" (
        "id" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "dialogId" uuid NOT NULL,
        "status" character varying NOT NULL,
        "description" character varying NOT NULL DEFAULT '',
        "discount" numeric(12,2) NOT NULL DEFAULT 0,
        "subtotal" numeric(12,2) NOT NULL DEFAULT 0,
        "amount" numeric(12,2) NOT NULL DEFAULT 0,
        "receiptContact" character varying NOT NULL DEFAULT '',
        "replacesInvoiceId" uuid,
        "idempotencyKey" uuid NOT NULL,
        "paymentId" character varying,
        "confirmationUrl" text,
        "expiresAt" TIMESTAMP WITH TIME ZONE,
        "checkedAt" TIMESTAMP WITH TIME ZONE,
        "stale" boolean NOT NULL DEFAULT false,
        "deliveryFailure" character varying,
        "doublePaid" boolean NOT NULL DEFAULT false,
        "paymentError" text,
        "refundedAmount" numeric(12,2) NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_invoices" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_invoices_idempotency" UNIQUE ("idempotencyKey"),
        CONSTRAINT "FK_invoices_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id"),
        CONSTRAINT "FK_invoices_dialog" FOREIGN KEY ("dialogId") REFERENCES "dialogs"("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "invoice_lines" (
        "id" uuid NOT NULL,
        "invoiceId" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "position" integer NOT NULL,
        "catalogItemId" uuid,
        "name" character varying NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "type" character varying NOT NULL,
        "quantity" numeric(12,3) NOT NULL,
        "price" numeric(12,2) NOT NULL,
        "vatRate" character varying NOT NULL,
        "manual" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_invoice_lines" PRIMARY KEY ("id"),
        CONSTRAINT "FK_invoice_lines_invoice" FOREIGN KEY ("invoiceId")
          REFERENCES "invoices"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "refunds" (
        "id" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "invoiceId" uuid NOT NULL,
        "full" boolean NOT NULL DEFAULT true,
        "reason" text NOT NULL DEFAULT '',
        "amount" numeric(12,2) NOT NULL,
        "status" character varying NOT NULL,
        "idempotencyKey" uuid NOT NULL,
        "refundId" character varying,
        "error" text,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_refunds" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_refunds_idempotency" UNIQUE ("idempotencyKey"),
        CONSTRAINT "FK_refunds_invoice" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "refund_lines" (
        "id" uuid NOT NULL,
        "refundId" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "position" integer NOT NULL,
        "catalogItemId" uuid,
        "name" character varying NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "type" character varying NOT NULL,
        "quantity" numeric(12,3) NOT NULL,
        "price" numeric(12,2) NOT NULL,
        "vatRate" character varying NOT NULL,
        "manual" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_refund_lines" PRIMARY KEY ("id"),
        CONSTRAINT "FK_refund_lines_refund" FOREIGN KEY ("refundId")
          REFERENCES "refunds"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "agent_sessions" (
        "id" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "dialogId" uuid NOT NULL,
        "mode" character varying,
        "replacesInvoiceId" uuid,
        "selectedMessageIds" jsonb NOT NULL DEFAULT '[]',
        "matches" jsonb NOT NULL DEFAULT '[]',
        "clientQuestion" text,
        "discountHint" text,
        "pendingChoice" boolean NOT NULL DEFAULT false,
        "notices" jsonb NOT NULL DEFAULT '[]',
        "refundId" uuid,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_agent_sessions" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_agent_sessions_dialog" UNIQUE ("businessId", "dialogId"),
        CONSTRAINT "FK_agent_sessions_dialog" FOREIGN KEY ("dialogId") REFERENCES "dialogs"("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "agent_messages" (
        "id" uuid NOT NULL,
        "sessionId" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "role" character varying NOT NULL,
        "text" text NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_agent_messages" PRIMARY KEY ("id"),
        CONSTRAINT "FK_agent_messages_session" FOREIGN KEY ("sessionId")
          REFERENCES "agent_sessions"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_invoices_dialog" ON "invoices" ("businessId", "dialogId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "agent_messages"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "agent_sessions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "refund_lines"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "refunds"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "invoice_lines"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "invoices"`);
  }
}

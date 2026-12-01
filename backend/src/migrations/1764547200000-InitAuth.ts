import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Access schema: users, businesses, sessions, email_tokens.
 *
 * Rollback / data plan
 * - `down` drops email_tokens, sessions, businesses, and users. Every row in those tables is deleted.
 * - Command: `npm run migration:revert` (validated DATABASE_URL).
 * - Before reverting a database that holds real accounts, take a pg_dump and restore it if the revert was a mistake.
 * - Postgres runs this migration in a transaction. A failed `up` rolls back and startup fails.
 *   Do not turn synchronize on to recover; fix forward, revert, or restore the dump, then restart.
 * - Production and development start with synchronize disabled. Pending migrations run on startup.
 * - `CREATE TABLE IF NOT EXISTS` lets the first run adopt a database that synchronize already created.
 *   After this migration is recorded, revert still drops the tables.
 */
export class InitAuth1764547200000 implements MigrationInterface {
  name = 'InitAuth1764547200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "email" character varying NOT NULL,
        "passwordHash" character varying NOT NULL,
        "emailVerified" boolean NOT NULL DEFAULT false,
        "onboardingCompleted" boolean NOT NULL DEFAULT false,
        "failedLoginAttempts" integer NOT NULL DEFAULT 0,
        "lockedUntil" TIMESTAMP WITH TIME ZONE,
        "verifyEmailSentAt" TIMESTAMP WITH TIME ZONE,
        "passwordResetSentAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_users" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "businesses" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "userId" character varying NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_businesses" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_businesses_userId" UNIQUE ("userId")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sessions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "userId" character varying NOT NULL,
        "tokenHash" character varying NOT NULL,
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_sessions" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_sessions_tokenHash" UNIQUE ("tokenHash")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "email_tokens" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "userId" character varying NOT NULL,
        "type" character varying NOT NULL,
        "tokenHash" character varying NOT NULL,
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "usedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_email_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_email_tokens_tokenHash" UNIQUE ("tokenHash")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "email_tokens"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sessions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "businesses"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
  }
}

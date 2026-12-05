import Joi from 'joi';
import { AppConfig } from './app-config';

export const envSchema = Joi.object({
  NODE_ENV: Joi.string().default('development'),
  DATABASE_URL: Joi.string()
    .pattern(/^postgres(ql)?:\/\//)
    .required(),
  PORT: Joi.number().port().default(3001),
  FRONTEND_URL: Joi.string().default('http://localhost:3000'),
  SESSION_TTL_DAYS: Joi.string().allow('').default('7'),
  DEV_MAILBOX: Joi.string().valid('0', '1', '').default('0'),
  SMTP_HOST: Joi.string().allow('').default(''),
  SMTP_PORT: Joi.string().allow('').default(''),
  SMTP_SECURE: Joi.string().valid('0', '1', '').default(''),
  SMTP_USER: Joi.string().allow('').default(''),
  SMTP_PASS: Joi.string().allow('').default(''),
  MAIL_FROM: Joi.string().allow('').default(''),
  AGENT_URL: Joi.string().allow('').default(''),
  AGENT_SERVICE_TOKEN: Joi.string().allow('').default(''),
  SECRETS_KEY: Joi.string().pattern(/^$|^[0-9a-fA-F]{64}$/).allow('').default(''),
  TELEGRAM_WEBHOOK_BASE_URL: Joi.string().allow('').default(''),
  TELEGRAM_API_BASE: Joi.string().allow('').default('https://api.telegram.org'),
  YOOKASSA_API_BASE: Joi.string().allow('').default('https://api.yookassa.ru/v3'),
}).unknown(true);

export type ValidatedEnv = {
  NODE_ENV: string;
  DATABASE_URL: string;
  PORT: number | string;
  FRONTEND_URL: string;
  SESSION_TTL_DAYS: string;
  DEV_MAILBOX: string;
  SMTP_HOST: string;
  SMTP_PORT: string;
  SMTP_SECURE: string;
  SMTP_USER: string;
  SMTP_PASS: string;
  MAIL_FROM: string;
  AGENT_URL: string;
  AGENT_SERVICE_TOKEN: string;
  SECRETS_KEY: string;
  TELEGRAM_WEBHOOK_BASE_URL: string;
  TELEGRAM_API_BASE: string;
  YOOKASSA_API_BASE: string;
};

const DEV_SECRETS_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function secretsKey(raw: string, nodeEnv: string): string {
  if (raw) return raw.toLowerCase();
  if (nodeEnv === 'production') {
    throw new Error('SECRETS_KEY is required in production');
  }
  return DEV_SECRETS_KEY;
}

function sessionTtlMs(raw: string): number {
  const days = Number(raw);
  if (!Number.isFinite(days) || days <= 0) return 7 * 24 * 60 * 60 * 1000;
  return days * 24 * 60 * 60 * 1000;
}

export function toAppConfig(env: ValidatedEnv): AppConfig {
  const nodeEnv = env.NODE_ENV || 'development';
  const smtpPort = Number(env.SMTP_PORT || 587);
  const port = Number(env.PORT || 3001);
  const devMailboxRequested = env.DEV_MAILBOX === '1';
  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    databaseUrl: env.DATABASE_URL,
    port: Number.isFinite(port) && port > 0 ? port : 3001,
    frontendUrl: (env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, ''),
    sessionTtlMs: sessionTtlMs(env.SESSION_TTL_DAYS ?? '7'),
    sessionCookieSecure: nodeEnv === 'production',
    devMailbox: nodeEnv !== 'production' && devMailboxRequested,
    bcryptRounds: nodeEnv === 'test' ? 4 : 10,
    agentUrl: (env.AGENT_URL || (nodeEnv === 'test' ? '' : 'http://127.0.0.1:8000')).replace(/\/$/, ''),
    agentServiceToken: env.AGENT_SERVICE_TOKEN || 'dev-agent-token',
    secretsKey: secretsKey(env.SECRETS_KEY ?? '', nodeEnv),
    telegramWebhookBaseUrl: (env.TELEGRAM_WEBHOOK_BASE_URL || '').replace(/\/$/, ''),
    telegramApiBase: (env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/$/, ''),
    yookassaApiBase: (env.YOOKASSA_API_BASE || 'https://api.yookassa.ru/v3').replace(/\/$/, ''),
    smtp: {
      host: env.SMTP_HOST || '',
      port: Number.isFinite(smtpPort) && smtpPort > 0 ? smtpPort : 587,
      secure: smtpPort === 465 || env.SMTP_SECURE === '1',
      user: env.SMTP_USER || '',
      pass: env.SMTP_PASS || '',
      from: env.MAIL_FROM || 'noreply@localhost',
    },
  };
}

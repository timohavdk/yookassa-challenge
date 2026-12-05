export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface AppConfig {
  nodeEnv: string;
  isProduction: boolean;
  isTest: boolean;
  databaseUrl: string;
  port: number;
  frontendUrl: string;
  sessionTtlMs: number;
  sessionCookieSecure: boolean;
  devMailbox: boolean;
  bcryptRounds: number;
  smtp: SmtpConfig;
  agentUrl: string;
  agentServiceToken: string;
  secretsKey: string;
  telegramWebhookBaseUrl: string;
  telegramApiBase: string;
  yookassaApiBase: string;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

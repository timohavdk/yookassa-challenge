export interface BotRuntime {
  webhookBaseUrl: string;
}

export const BOT_RUNTIME = Symbol('BOT_RUNTIME');

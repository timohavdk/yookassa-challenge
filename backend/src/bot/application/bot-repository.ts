export interface StoredBot {
  id: string;
  businessId: string;
  telegramBotId: string;
  name: string;
  username: string;
  tokenCiphertext: string | null;
  tokenMask: string;
  secretHash: string | null;
  greeting: string;
  status: 'connected' | 'disconnected';
  connectedAt: Date | null;
  disconnectedAt: Date | null;
}

export interface BotRepository {
  findByBusinessId(businessId: string): Promise<StoredBot | null>;
  findByTelegramBotId(telegramBotId: string): Promise<StoredBot | null>;
  findById(id: string): Promise<StoredBot | null>;
  saveBot(bot: StoredBot): Promise<void>;
  isUpdateProcessed(botId: string, updateId: string): Promise<boolean>;
  markUpdateProcessed(botId: string, updateId: string): Promise<void>;
  deleteById(id: string): Promise<void>;
}

export const BOT_REPOSITORY = Symbol('BOT_REPOSITORY');

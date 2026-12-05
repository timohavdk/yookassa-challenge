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

export interface StoredDialog {
  id: string;
  businessId: string;
  botId: string;
  chatId: string;
  clientName: string;
  clientUsername: string;
}

export interface StoredDialogMessage {
  id: string;
  dialogId: string;
  businessId: string;
  updateId: string;
  direction: 'in' | 'out';
  text: string;
}

export interface UpsertDialogInput {
  businessId: string;
  botId: string;
  chatId: string;
  clientName: string;
  clientUsername: string;
}

export interface BotRepository {
  findByBusinessId(businessId: string): Promise<StoredBot | null>;
  findByTelegramBotId(telegramBotId: string): Promise<StoredBot | null>;
  findById(id: string): Promise<StoredBot | null>;
  saveBot(bot: StoredBot): Promise<void>;
  isUpdateProcessed(botId: string, updateId: string): Promise<boolean>;
  markUpdateProcessed(botId: string, updateId: string): Promise<void>;
  upsertDialog(input: UpsertDialogInput): Promise<StoredDialog>;
  saveMessage(message: StoredDialogMessage): Promise<void>;
  hasOutbound(dialogId: string, updateId: string): Promise<boolean>;
  deleteById(id: string): Promise<void>;
}

export const BOT_REPOSITORY = Symbol('BOT_REPOSITORY');

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { QueryFailedError, Repository } from 'typeorm';
import {
  BotRepository,
  StoredBot,
  StoredDialog,
  StoredDialogMessage,
  UpsertDialogInput,
} from '../application/bot-repository';
import { DialogMessageOrm } from './persistence/dialog-message.orm-entity';
import { DialogOrm } from './persistence/dialog.orm-entity';
import { TelegramBotOrm } from './persistence/telegram-bot.orm-entity';
import { TelegramUpdateOrm } from './persistence/telegram-update.orm-entity';

@Injectable()
export class TypeOrmBotStore implements BotRepository {
  constructor(
    @InjectRepository(TelegramBotOrm) private readonly bots: Repository<TelegramBotOrm>,
    @InjectRepository(DialogOrm) private readonly dialogs: Repository<DialogOrm>,
    @InjectRepository(DialogMessageOrm) private readonly messages: Repository<DialogMessageOrm>,
    @InjectRepository(TelegramUpdateOrm) private readonly updates: Repository<TelegramUpdateOrm>,
  ) {}

  findByBusinessId(businessId: string): Promise<StoredBot | null> {
    return this.bots.findOne({ where: { businessId } });
  }

  findByTelegramBotId(telegramBotId: string): Promise<StoredBot | null> {
    return this.bots.findOne({ where: { telegramBotId } });
  }

  findById(id: string): Promise<StoredBot | null> {
    return this.bots.findOne({ where: { id } });
  }

  async saveBot(bot: StoredBot): Promise<void> {
    await this.bots.save(bot);
  }

  async isUpdateProcessed(botId: string, updateId: string): Promise<boolean> {
    const found = await this.updates.findOne({ where: { botId, updateId } });
    return Boolean(found);
  }

  async markUpdateProcessed(botId: string, updateId: string): Promise<void> {
    try {
      await this.updates.insert({ id: randomUUID(), botId, updateId });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }

  async upsertDialog(input: UpsertDialogInput): Promise<StoredDialog> {
    const existing = await this.dialogs.findOne({ where: { botId: input.botId, chatId: input.chatId } });
    if (existing) {
      existing.clientName = input.clientName;
      existing.clientUsername = input.clientUsername;
      await this.dialogs.save(existing);
      return existing;
    }
    const created: StoredDialog = { id: randomUUID(), ...input };
    await this.dialogs.save(created);
    return created;
  }

  async saveMessage(message: StoredDialogMessage): Promise<void> {
    try {
      await this.messages.insert({ ...message, createdAt: new Date() });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }

  async hasOutbound(dialogId: string, updateId: string): Promise<boolean> {
    const found = await this.messages.findOne({ where: { dialogId, updateId, direction: 'out' } });
    return Boolean(found);
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (error instanceof QueryFailedError) {
    const driver = (error as QueryFailedError & { driverError?: { code?: string } }).driverError;
    return driver?.code === '23505';
  }
  return typeof error === 'object' && error !== null && 'code' in error
    && (error as { code?: string }).code === '23505';
}

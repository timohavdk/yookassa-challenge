import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { isUniqueViolation } from '../../auth/infrastructure/persistence/unique-violation';
import { BotRepository, StoredBot } from '../application/bot-repository';
import { TelegramBotOrm } from './persistence/telegram-bot.orm-entity';
import { TelegramUpdateOrm } from './persistence/telegram-update.orm-entity';

@Injectable()
export class TypeOrmBotStore implements BotRepository {
  constructor(
    @InjectRepository(TelegramBotOrm) private readonly bots: Repository<TelegramBotOrm>,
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

  async deleteById(id: string): Promise<void> {
    await this.bots.delete({ id });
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
}

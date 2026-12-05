import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { In, Repository } from 'typeorm';
import { isUniqueViolation } from '../../auth/infrastructure/persistence/unique-violation';
import {
  DialogRepository,
  DialogWithLastMessage,
  StoredDialog,
  StoredDialogMessage,
  UpsertDialogInput,
} from '../application/dialog-repository';
import { DeliveryFailure, MessageStatus } from '../contract';
import { DialogMessageOrm } from './persistence/dialog-message.orm-entity';
import { DialogOrm } from './persistence/dialog.orm-entity';

@Injectable()
export class TypeOrmDialogStore implements DialogRepository {
  constructor(
    @InjectRepository(DialogOrm) private readonly dialogs: Repository<DialogOrm>,
    @InjectRepository(DialogMessageOrm) private readonly messages: Repository<DialogMessageOrm>,
  ) {}

  /** Меняет только имя и username: счётчик и время пишут атомарные UPDATE. */
  async upsertDialog(input: UpsertDialogInput): Promise<StoredDialog> {
    const where = { botId: input.botId, chatId: input.chatId };
    const existing = await this.dialogs.findOne({ where });
    if (!existing) {
      const created: StoredDialog = { id: randomUUID(), ...input, lastMessageAt: null, unreadCount: 0 };
      try {
        await this.dialogs.insert(created);
        return created;
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }
    }
    const names = { clientName: input.clientName, clientUsername: input.clientUsername };
    await this.dialogs.update(where, names);
    return { ...(existing ?? await this.dialogs.findOneOrFail({ where })), ...names };
  }

  findDialog(businessId: string, dialogId: string): Promise<StoredDialog | null> {
    return this.dialogs.findOne({ where: { id: dialogId, businessId } });
  }

  async listDialogs(businessId: string): Promise<DialogWithLastMessage[]> {
    const dialogs = await this.dialogs
      .createQueryBuilder('dialog')
      .where('dialog.businessId = :businessId', { businessId })
      .orderBy('dialog.lastMessageAt', 'DESC', 'NULLS LAST')
      .addOrderBy('dialog.id', 'ASC')
      .getMany();
    if (dialogs.length === 0) return [];
    const latest = await this.messages
      .createQueryBuilder('message')
      .distinctOn(['message.dialogId'])
      .where({ dialogId: In(dialogs.map((dialog) => dialog.id)) })
      .orderBy('message.dialogId')
      .addOrderBy('message.createdAt', 'DESC')
      .addOrderBy('message.seq', 'DESC')
      .getMany();
    const byDialog = new Map(latest.map((message) => [message.dialogId, message]));
    return dialogs.map((dialog) => ({ dialog, lastMessage: byDialog.get(dialog.id) ?? null }));
  }

  listMessages(dialogId: string): Promise<StoredDialogMessage[]> {
    return this.messages.find({ where: { dialogId }, order: { createdAt: 'ASC', seq: 'ASC' } });
  }

  lastMessage(dialogId: string): Promise<StoredDialogMessage | null> {
    return this.messages.findOne({ where: { dialogId }, order: { createdAt: 'DESC', seq: 'DESC' } });
  }

  async saveMessage(message: StoredDialogMessage): Promise<boolean> {
    try {
      await this.messages.insert(message);
      return true;
    } catch (error) {
      if (isUniqueViolation(error)) return false;
      throw error;
    }
  }

  async updateDelivery(messageId: string, status: MessageStatus, failure: DeliveryFailure | null): Promise<void> {
    await this.messages.update({ id: messageId }, { status, failure });
  }

  async hasOutbound(dialogId: string, updateId: string): Promise<boolean> {
    const found = await this.messages.findOne({ where: { dialogId, updateId, direction: 'out' } });
    return Boolean(found);
  }

  async recordActivity(dialogId: string, at: Date, unread: boolean): Promise<void> {
    await this.dialogs
      .createQueryBuilder()
      .update(DialogOrm)
      .set({
        lastMessageAt: () => 'GREATEST(COALESCE("lastMessageAt", :at), :at)',
        unreadCount: () => (unread ? '"unreadCount" + 1' : '"unreadCount"'),
      })
      .where('id = :id', { id: dialogId })
      .setParameter('at', at)
      .execute();
  }

  async markRead(dialogId: string): Promise<void> {
    await this.dialogs.update({ id: dialogId }, { unreadCount: 0 });
  }
}

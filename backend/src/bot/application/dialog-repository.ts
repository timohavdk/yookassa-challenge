import { randomUUID } from 'crypto';
import { DeliveryFailure, MessageDirection, MessageMedia, MessageStatus } from '../contract';

export interface StoredDialog {
  id: string;
  businessId: string;
  botId: string;
  chatId: string;
  clientName: string;
  clientUsername: string;
  lastMessageAt: Date | null;
  unreadCount: number;
}

export interface StoredDialogMessage {
  id: string;
  dialogId: string;
  businessId: string;
  /** update_id входящего обновления; у ответов предпринимателя null. */
  updateId: string | null;
  direction: MessageDirection;
  text: string;
  media: MessageMedia | null;
  status: MessageStatus;
  failure: DeliveryFailure | null;
  createdAt: Date;
}

export type NewMessageFields = Pick<StoredDialogMessage, 'updateId' | 'direction' | 'text' | 'status' | 'createdAt'>
  & Partial<Pick<StoredDialogMessage, 'media' | 'failure'>>;

export function newDialogMessage(
  dialog: Pick<StoredDialog, 'id' | 'businessId'>,
  fields: NewMessageFields,
): StoredDialogMessage {
  return {
    id: randomUUID(),
    dialogId: dialog.id,
    businessId: dialog.businessId,
    media: null,
    failure: null,
    ...fields,
  };
}

export interface UpsertDialogInput {
  businessId: string;
  botId: string;
  chatId: string;
  clientName: string;
  clientUsername: string;
}

export interface DialogWithLastMessage {
  dialog: StoredDialog;
  lastMessage: StoredDialogMessage | null;
}

export interface DialogRepository {
  upsertDialog(input: UpsertDialogInput): Promise<StoredDialog>;
  findDialog(businessId: string, dialogId: string): Promise<StoredDialog | null>;
  /** Новые сверху по времени последнего сообщения. */
  listDialogs(businessId: string): Promise<DialogWithLastMessage[]>;
  /** В порядке поступления. */
  listMessages(dialogId: string): Promise<StoredDialogMessage[]>;
  lastMessage(dialogId: string): Promise<StoredDialogMessage | null>;
  /** false, если сообщение этого update_id и направления уже сохранено. */
  saveMessage(message: StoredDialogMessage): Promise<boolean>;
  updateDelivery(messageId: string, status: MessageStatus, failure: DeliveryFailure | null): Promise<void>;
  hasOutbound(dialogId: string, updateId: string): Promise<boolean>;
  recordActivity(dialogId: string, at: Date, unread: boolean): Promise<void>;
  markRead(dialogId: string): Promise<void>;
}

export const DIALOG_REPOSITORY = Symbol('DIALOG_REPOSITORY');

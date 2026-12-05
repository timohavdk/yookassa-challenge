import { DialogMessageView, DialogSummary } from '../contract';
import { StoredDialog, StoredDialogMessage } from './dialog-repository';

export function presentMessage(message: StoredDialogMessage): DialogMessageView {
  return {
    id: message.id,
    direction: message.direction,
    text: message.text,
    media: message.media,
    status: message.status,
    failure: message.failure,
    createdAt: message.createdAt.toISOString(),
  };
}

export function presentDialog(dialog: StoredDialog, lastMessage: StoredDialogMessage | null): DialogSummary {
  return {
    id: dialog.id,
    clientName: dialog.clientName,
    clientUsername: dialog.clientUsername,
    lastMessage: lastMessage ? presentMessage(lastMessage) : null,
    lastMessageAt: dialog.lastMessageAt?.toISOString() ?? null,
    unreadCount: dialog.unreadCount,
  };
}

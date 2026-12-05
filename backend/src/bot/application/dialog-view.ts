import { ApiException } from '../../common/api.exception';
import { DIALOG_NOT_FOUND_MESSAGE, DialogMessageView, DialogSummary } from '../contract';
import { DialogRepository, StoredDialog, StoredDialogMessage } from './dialog-repository';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

/** Чужой и несуществующий диалог неотличимы: оба 404. */
export async function requireDialog(
  dialogs: DialogRepository,
  businessId: string,
  dialogId: string,
): Promise<StoredDialog> {
  const dialog = UUID_PATTERN.test(dialogId) ? await dialogs.findDialog(businessId, dialogId) : null;
  if (!dialog) throw new ApiException(404, 'dialog_not_found', DIALOG_NOT_FOUND_MESSAGE);
  return dialog;
}

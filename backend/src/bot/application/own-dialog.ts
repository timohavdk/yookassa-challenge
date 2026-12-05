import { ApiException } from '../../common/api.exception';
import { DIALOG_NOT_FOUND_MESSAGE } from '../contract';
import { DialogRepository, StoredDialog } from './dialog-repository';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Чужой и несуществующий диалог неотличимы: оба 404. */
export async function requireOwnDialog(
  dialogs: DialogRepository,
  businessId: string,
  dialogId: string,
): Promise<StoredDialog> {
  const dialog = UUID_PATTERN.test(dialogId) ? await dialogs.findDialog(businessId, dialogId) : null;
  if (!dialog) throw new ApiException(404, 'dialog_not_found', DIALOG_NOT_FOUND_MESSAGE);
  return dialog;
}

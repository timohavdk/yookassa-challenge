import { Inject, Injectable } from '@nestjs/common';
import { DialogSummary } from '../contract';
import { DialogEvents } from './dialog-events';
import { DIALOG_REPOSITORY, DialogRepository } from './dialog-repository';
import { presentDialog } from './dialog-view';
import { requireOwnDialog } from './own-dialog';

@Injectable()
export class ReadDialog {
  constructor(
    @Inject(DIALOG_REPOSITORY) private readonly dialogs: DialogRepository,
    private readonly events: DialogEvents,
  ) {}

  /** Отдаёт состояние после сброса: сообщение, пришедшее во время запроса, снова непрочитано. */
  async execute(businessId: string, dialogId: string): Promise<DialogSummary> {
    const dialog = await requireOwnDialog(this.dialogs, businessId, dialogId);
    if (dialog.unreadCount > 0) {
      await this.dialogs.markRead(dialog.id);
      this.events.publish(businessId, { dialogId: dialog.id });
    }
    const [fresh, lastMessage] = await Promise.all([
      this.dialogs.findDialog(businessId, dialog.id),
      this.dialogs.lastMessage(dialog.id),
    ]);
    return presentDialog(fresh ?? dialog, lastMessage);
  }
}

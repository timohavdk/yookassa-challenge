import { Inject, Injectable } from '@nestjs/common';
import { DialogSummary } from '../contract';
import { DialogEvents } from './dialog-events';
import { DIALOG_REPOSITORY, DialogRepository } from './dialog-repository';
import { presentDialog, requireDialog } from './dialog-view';

@Injectable()
export class ReadDialog {
  constructor(
    @Inject(DIALOG_REPOSITORY) private readonly dialogs: DialogRepository,
    private readonly events: DialogEvents,
  ) {}

  async execute(businessId: string, dialogId: string): Promise<DialogSummary> {
    const dialog = await requireDialog(this.dialogs, businessId, dialogId);
    if (dialog.unreadCount > 0) {
      await this.dialogs.markRead(dialog.id);
      this.events.publish(businessId, { dialogId: dialog.id });
    }
    const lastMessage = await this.dialogs.lastMessage(dialog.id);
    return presentDialog({ ...dialog, unreadCount: 0 }, lastMessage);
  }
}

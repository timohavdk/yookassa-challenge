import { Inject, Injectable } from '@nestjs/common';
import { DialogView } from '../contract';
import { DIALOG_INVOICES, DialogInvoices } from './dialog-invoices';
import { DIALOG_REPOSITORY, DialogRepository } from './dialog-repository';
import { presentDialog, presentMessage } from './dialog-view';
import { requireOwnDialog } from './own-dialog';

@Injectable()
export class GetDialog {
  constructor(
    @Inject(DIALOG_REPOSITORY) private readonly dialogs: DialogRepository,
    @Inject(DIALOG_INVOICES) private readonly invoices: DialogInvoices,
  ) {}

  async execute(businessId: string, dialogId: string): Promise<DialogView> {
    const dialog = await requireOwnDialog(this.dialogs, businessId, dialogId);
    const [messages, invoices] = await Promise.all([
      this.dialogs.listMessages(dialog.id),
      this.invoices.listForDialog(businessId, dialog.id),
    ]);
    return {
      dialog: presentDialog(dialog, messages[messages.length - 1] ?? null),
      messages: messages.map(presentMessage),
      invoices,
    };
  }
}

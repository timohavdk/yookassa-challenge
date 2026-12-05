import { Injectable } from '@nestjs/common';
import { DialogInvoices } from '../application/dialog-invoices';
import { DialogInvoiceView } from '../contract';

/** Счета выставляет use-case 6. Пока его нет, у диалога счетов нет. */
@Injectable()
export class NoDialogInvoices implements DialogInvoices {
  async listForDialog(): Promise<DialogInvoiceView[]> {
    return [];
  }
}

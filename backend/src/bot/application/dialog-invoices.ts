import { DialogInvoiceView } from '../contract';

export interface DialogInvoices {
  listForDialog(businessId: string, dialogId: string): Promise<DialogInvoiceView[]>;
}

export const DIALOG_INVOICES = Symbol('DIALOG_INVOICES');

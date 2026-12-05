import { Inject, Injectable } from '@nestjs/common';
import { DialogInvoices } from '../../bot/application/dialog-invoices';
import { DialogInvoiceView } from '../../bot/contract';
import { DraftFreshness } from '../../bot/application/draft-freshness';
import { INVOICE_STORE, InvoiceStore } from './invoice-repository';
import { presentInvoice } from './present';

@Injectable()
export class DialogInvoiceQuery implements DialogInvoices {
  constructor(@Inject(INVOICE_STORE) private readonly store: InvoiceStore) {}

  async listForDialog(businessId: string, dialogId: string): Promise<DialogInvoiceView[]> {
    const invoices = await this.store.listByDialog(businessId, dialogId);
    return invoices.map(presentInvoice);
  }
}

@Injectable()
export class MarkDraftsStale implements DraftFreshness {
  constructor(@Inject(INVOICE_STORE) private readonly store: InvoiceStore) {}

  async markStale(businessId: string, dialogId: string): Promise<void> {
    await this.store.markDraftsStale(businessId, dialogId);
  }
}

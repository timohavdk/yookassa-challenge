import { Injectable } from '@nestjs/common';
import { DialogInvoices } from '../../bot/application/dialog-invoices';
import { DialogInvoiceView } from '../../bot/contract';
import { DraftFreshness } from '../../bot/application/draft-freshness';
import { TypeOrmInvoiceStore } from '../infrastructure/typeorm-invoice-store';
import { presentInvoice } from './present';

@Injectable()
export class DialogInvoiceQuery implements DialogInvoices {
  constructor(private readonly store: TypeOrmInvoiceStore) {}

  async listForDialog(businessId: string, dialogId: string): Promise<DialogInvoiceView[]> {
    const invoices = await this.store.listByDialog(businessId, dialogId);
    return invoices.map(presentInvoice);
  }
}

@Injectable()
export class MarkDraftsStale implements DraftFreshness {
  constructor(private readonly store: TypeOrmInvoiceStore) {}

  async markStale(businessId: string, dialogId: string): Promise<void> {
    await this.store.markDraftsStale(businessId, dialogId);
  }
}

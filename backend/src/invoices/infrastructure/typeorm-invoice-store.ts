import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { DeliveryFailure, InvoiceStatus } from '../../bot/contract';
import { VAT_RATES, VatRate } from '../../business/contract';
import { CatalogMatch } from '../contract';
import { InvoiceStore, StoredInvoice, StoredRefund, StoredSession } from '../application/invoice-repository';
import { QuoteLine, asMoney, normalizeQuantity } from '../domain/quote';
import { AgentMessageOrm } from './persistence/agent-message.orm-entity';
import { AgentSessionOrm } from './persistence/agent-session.orm-entity';
import { InvoiceLineOrm } from './persistence/invoice-line.orm-entity';
import { InvoiceOrm } from './persistence/invoice.orm-entity';
import { RefundLineOrm } from './persistence/refund-line.orm-entity';
import { RefundOrm } from './persistence/refund.orm-entity';
import { IssuedInvoiceLineOrm } from '../../business/infrastructure/persistence/issued-invoice-line.orm-entity';

@Injectable()
export class TypeOrmInvoiceStore implements InvoiceStore {
  constructor(private readonly dataSource: DataSource) {}

  async listByDialog(businessId: string, dialogId: string): Promise<StoredInvoice[]> {
    const rows = await this.dataSource.getRepository(InvoiceOrm).find({
      where: { businessId, dialogId },
      order: { createdAt: 'ASC' },
    });
    return Promise.all(rows.map((row) => this.hydrateInvoice(row)));
  }

  async listByBusiness(businessId: string): Promise<StoredInvoice[]> {
    const rows = await this.dataSource.getRepository(InvoiceOrm).find({
      where: { businessId },
      order: { createdAt: 'ASC' },
    });
    return Promise.all(rows.map((row) => this.hydrateInvoice(row)));
  }

  async findInvoice(businessId: string, invoiceId: string): Promise<StoredInvoice | null> {
    const row = await this.dataSource.getRepository(InvoiceOrm).findOne({ where: { id: invoiceId, businessId } });
    return row ? this.hydrateInvoice(row) : null;
  }

  async saveInvoice(invoice: StoredInvoice): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(InvoiceOrm).save(this.invoiceRow(invoice));
      await manager.getRepository(InvoiceLineOrm).delete({ invoiceId: invoice.id });
      if (invoice.lines.length) {
        await manager.getRepository(InvoiceLineOrm).save(invoice.lines.map((line, position) => ({
          id: randomUUID(),
          invoiceId: invoice.id,
          businessId: invoice.businessId,
          position,
          ...this.lineColumns(line),
        })));
      }
    });
  }

  async markDraftsStale(businessId: string, dialogId: string): Promise<void> {
    await this.dataSource.getRepository(InvoiceOrm).update(
      { businessId, dialogId, status: 'draft' },
      { stale: true },
    );
  }

  async saveIssuedLines(invoice: StoredInvoice): Promise<void> {
    const repo = this.dataSource.getRepository(IssuedInvoiceLineOrm);
    const existing = await repo.count({ where: { invoiceId: invoice.id } });
    if (existing) return;
    await repo.save(invoice.lines.map((line) => ({
      id: randomUUID(),
      businessId: invoice.businessId,
      invoiceId: invoice.id,
      name: line.name,
      description: line.description,
      type: line.type,
      price: line.price,
      unit: '',
      vatRate: line.vatRate,
    })));
  }

  async findRefund(businessId: string, refundId: string): Promise<StoredRefund | null> {
    const row = await this.dataSource.getRepository(RefundOrm).findOne({ where: { id: refundId, businessId } });
    return row ? this.hydrateRefund(row) : null;
  }

  async saveRefund(refund: StoredRefund): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(RefundOrm).save({
        id: refund.id,
        businessId: refund.businessId,
        invoiceId: refund.invoiceId,
        full: refund.full,
        reason: refund.reason,
        amount: refund.amount,
        status: refund.status,
        idempotencyKey: refund.idempotencyKey,
        refundId: refund.refundId,
        error: refund.error,
      });
      await manager.getRepository(RefundLineOrm).delete({ refundId: refund.id });
      if (refund.lines.length) {
        await manager.getRepository(RefundLineOrm).save(refund.lines.map((line, position) => ({
          id: randomUUID(),
          refundId: refund.id,
          businessId: refund.businessId,
          position,
          ...this.lineColumns(line),
        })));
      }
    });
  }

  async findSession(businessId: string, dialogId: string): Promise<StoredSession | null> {
    const row = await this.dataSource.getRepository(AgentSessionOrm).findOne({ where: { businessId, dialogId } });
    if (!row) return null;
    const messages = await this.dataSource.getRepository(AgentMessageOrm).find({
      where: { sessionId: row.id },
      order: { createdAt: 'ASC' },
    });
    return this.sessionFrom(row, messages);
  }

  async saveSession(session: StoredSession): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(AgentSessionOrm).save({
        id: session.id,
        businessId: session.businessId,
        dialogId: session.dialogId,
        mode: session.mode,
        replacesInvoiceId: session.replacesInvoiceId,
        selectedMessageIds: session.selectedMessageIds,
        matches: session.matches,
        clientQuestion: session.clientQuestion,
        discountHint: session.discountHint,
        pendingChoice: session.pendingChoice,
        notices: session.notices,
        refundId: session.refundId,
      });
      await manager.getRepository(AgentMessageOrm).delete({ sessionId: session.id });
      if (session.messages.length) {
        await manager.getRepository(AgentMessageOrm).save(session.messages.map((message) => ({
          id: message.id,
          sessionId: session.id,
          businessId: session.businessId,
          role: message.role,
          text: message.text,
          createdAt: new Date(message.createdAt),
        })));
      }
    });
  }

  private async hydrateInvoice(row: InvoiceOrm): Promise<StoredInvoice> {
    const lines = await this.dataSource.getRepository(InvoiceLineOrm).find({
      where: { invoiceId: row.id },
      order: { position: 'ASC' },
    });
    return {
      id: row.id,
      businessId: row.businessId,
      dialogId: row.dialogId,
      status: row.status as InvoiceStatus,
      description: row.description,
      discount: asMoney(String(row.discount)) ?? '0.00',
      subtotal: asMoney(String(row.subtotal)) ?? '0.00',
      amount: asMoney(String(row.amount)) ?? '0.00',
      receiptContact: row.receiptContact,
      replacesInvoiceId: row.replacesInvoiceId,
      idempotencyKey: row.idempotencyKey,
      paymentId: row.paymentId,
      confirmationUrl: row.confirmationUrl,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      checkedAt: row.checkedAt?.toISOString() ?? null,
      stale: row.stale,
      deliveryFailure: row.deliveryFailure as DeliveryFailure | null,
      doublePaid: row.doublePaid,
      paymentError: row.paymentError,
      refundedAmount: asMoney(String(row.refundedAmount)) ?? '0.00',
      lines: lines.map((line) => this.lineFrom(line)),
      createdAt: row.createdAt.toISOString(),
    };
  }

  private invoiceRow(invoice: StoredInvoice): Partial<InvoiceOrm> {
    return {
      id: invoice.id,
      businessId: invoice.businessId,
      dialogId: invoice.dialogId,
      status: invoice.status,
      description: invoice.description,
      discount: invoice.discount,
      subtotal: invoice.subtotal,
      amount: invoice.amount,
      receiptContact: invoice.receiptContact,
      replacesInvoiceId: invoice.replacesInvoiceId,
      idempotencyKey: invoice.idempotencyKey,
      paymentId: invoice.paymentId,
      confirmationUrl: invoice.confirmationUrl,
      expiresAt: invoice.expiresAt ? new Date(invoice.expiresAt) : null,
      checkedAt: invoice.checkedAt ? new Date(invoice.checkedAt) : null,
      stale: invoice.stale,
      deliveryFailure: invoice.deliveryFailure,
      doublePaid: invoice.doublePaid,
      paymentError: invoice.paymentError,
      refundedAmount: invoice.refundedAmount,
      createdAt: new Date(invoice.createdAt),
    };
  }

  private async hydrateRefund(row: RefundOrm): Promise<StoredRefund> {
    const lines = await this.dataSource.getRepository(RefundLineOrm).find({
      where: { refundId: row.id },
      order: { position: 'ASC' },
    });
    return {
      id: row.id,
      businessId: row.businessId,
      invoiceId: row.invoiceId,
      full: row.full,
      reason: row.reason,
      amount: asMoney(String(row.amount)) ?? '0.00',
      status: row.status as StoredRefund['status'],
      idempotencyKey: row.idempotencyKey,
      refundId: row.refundId,
      error: row.error,
      lines: lines.map((line) => this.lineFrom(line)),
    };
  }

  private lineColumns(line: QuoteLine) {
    return {
      catalogItemId: line.catalogItemId,
      name: line.name,
      description: line.description,
      type: line.type,
      quantity: line.quantity,
      price: line.price,
      vatRate: line.vatRate,
      manual: line.manual,
    };
  }

  private lineFrom(line: InvoiceLineOrm | RefundLineOrm): QuoteLine {
    const vat = (VAT_RATES as readonly string[]).includes(line.vatRate) ? line.vatRate as VatRate : 'none';
    return {
      catalogItemId: line.catalogItemId,
      name: line.name,
      description: line.description,
      type: line.type === 'service' ? 'service' : 'product',
      quantity: normalizeQuantity(String(line.quantity)) ?? '1',
      price: asMoney(String(line.price)) ?? '0.00',
      vatRate: vat,
      manual: line.manual,
    };
  }

  private sessionFrom(row: AgentSessionOrm, messages: AgentMessageOrm[]): StoredSession {
    const mode = row.mode === 'new' || row.mode === 'replace' ? row.mode : null;
    return {
      id: row.id,
      businessId: row.businessId,
      dialogId: row.dialogId,
      mode,
      replacesInvoiceId: row.replacesInvoiceId,
      selectedMessageIds: row.selectedMessageIds ?? [],
      messages: messages.map((message) => ({
        id: message.id,
        role: message.role === 'entrepreneur' ? 'entrepreneur' : 'agent',
        text: message.text,
        createdAt: message.createdAt.toISOString(),
      })),
      matches: row.matches ?? [],
      clientQuestion: row.clientQuestion,
      discountHint: row.discountHint,
      pendingChoice: row.pendingChoice,
      notices: row.notices ?? [],
      refundId: row.refundId,
    };
  }
}

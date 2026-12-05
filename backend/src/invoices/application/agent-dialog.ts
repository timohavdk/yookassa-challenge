import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ApiException } from '../../common/api.exception';
import { VAT_RATES, VatRate } from '../../business/contract';
import { BOT_REPOSITORY, BotRepository } from '../../bot/application/bot-repository';
import { deliverText } from '../../bot/application/deliver-text';
import { DialogEvents } from '../../bot/application/dialog-events';
import { DIALOG_REPOSITORY, DialogRepository, newDialogMessage } from '../../bot/application/dialog-repository';
import { requireOwnDialog } from '../../bot/application/own-dialog';
import { isRecord } from '../../bot/application/record';
import { SendReply } from '../../bot/application/send-reply';
import { SecretBox } from '../../bot/domain/secret-box';
import { TELEGRAM_CLIENT, TelegramClient } from '../../bot/application/telegram-client';
import {
  DeliveryFailure,
  DialogInvoiceView,
  MESSAGE_EMPTY_MESSAGE,
  SendMessageResponse,
} from '../../bot/contract';
import {
  AgentContextRequest,
  AgentMessageRequest,
  AgentModeRequest,
  AgentSessionView,
  ConfirmInvoiceResponse,
  DESCRIPTION_TOO_LONG_MESSAGE,
  DISCOUNT_TOO_BIG_MESSAGE,
  DRAFT_EMPTY_MESSAGE,
  INVOICE_NOT_FOUND_MESSAGE,
  PAYMENT_DESCRIPTION_LIMIT,
  PAYMENT_RECEIVED_TEMPLATE,
  PRICE_REQUIRED_MESSAGE,
  QUANTITY_INVALID_MESSAGE,
  RECEIPT_REQUIRED_MESSAGE,
  REFUND_ABSENT_TEXT,
  REFUND_FULL_TEXT,
  REFUND_NOTICE_TEMPLATE,
  REFUND_PARTIAL_TEXT,
  REFUND_UNAVAILABLE_TEXT,
  SESSION_REQUIRED_MESSAGE,
  SyncInvoicesResponse,
  UNKNOWN_ITEM_MESSAGE,
  YOOKASSA_CONNECT_PATH,
  YOOKASSA_REQUIRED_CODE,
  YOOKASSA_REQUIRED_MESSAGE,
  InvoiceDraftView,
} from '../contract';
import { OrderCommand } from '../domain/order-intent';
import { Plan, openingText, planDialog } from '../domain/plan-dialog';
import {
  QuoteLine,
  formatMoney,
  isReceiptContact,
  lineKopecks,
  normalizeQuantity,
  parseMoney,
  paymentDescription,
  quoteLines,
} from '../domain/quote';
import { CatalogRow } from '../domain/search-catalog';
import { CATALOG_SOURCE, CatalogSource } from './catalog-source';
import { INVOICE_STORE, InvoiceStore, StoredInvoice, StoredSession } from './invoice-repository';
import { PAYMENT_GATEWAY, PaymentGateway, PaymentLookupFailed } from './payment-gateway';
import { invoiceClientText, presentDraft, presentInvoice, presentRefund } from './present';
import { YOOKASSA_READINESS, YooKassaReadiness, YooKassaState } from './yookassa-readiness';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class AgentDialog {
  constructor(
    @Inject(YOOKASSA_READINESS) private readonly yookassa: YooKassaReadiness,
    @Inject(DIALOG_REPOSITORY) private readonly dialogs: DialogRepository,
    @Inject(BOT_REPOSITORY) private readonly bots: BotRepository,
    @Inject(TELEGRAM_CLIENT) private readonly telegram: TelegramClient,
    private readonly secrets: SecretBox,
    private readonly events: DialogEvents,
    private readonly replies: SendReply,
    @Inject(CATALOG_SOURCE) private readonly catalog: CatalogSource,
    @Inject(INVOICE_STORE) private readonly store: InvoiceStore,
    @Inject(PAYMENT_GATEWAY) private readonly payments: PaymentGateway,
  ) {}

  async open(businessId: string, dialogId: string): Promise<AgentSessionView> {
    const state = await this.requireConnected(businessId);
    await requireOwnDialog(this.dialogs, businessId, dialogId);
    await this.syncDialog(businessId, dialogId);
    const invoices = await this.store.listByDialog(businessId, dialogId);
    const ready = await this.catalog.load(businessId);
    let session = await this.store.findSession(businessId, dialogId);
    if (!session) {
      const opening = openingText(invoices.map(planInvoice), ready.notices);
      session = this.blankSession(businessId, dialogId);
      session.notices = ready.notices;
      session.pendingChoice = opening.pendingChoice;
      session.messages.push(this.message('agent', opening.text));
      await this.store.saveSession(session);
    } else {
      session.notices = ready.notices;
      await this.store.saveSession(session);
    }
    return this.view(session, invoices, state);
  }

  async post(businessId: string, dialogId: string, body: unknown): Promise<AgentSessionView> {
    const state = await this.requireConnected(businessId);
    const text = readText(body);
    const session = await this.requireSession(businessId, dialogId);
    session.messages.push(this.message('entrepreneur', text));
    const folded = text.toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
    if (folded.includes('оплат') && !folded.includes('возврат')) {
      await this.syncDialog(businessId, dialogId);
    }
    await this.turn(session, text, state);
    return this.view(session, await this.store.listByDialog(businessId, dialogId), state);
  }

  async addContext(businessId: string, dialogId: string, body: unknown): Promise<AgentSessionView> {
    const state = await this.requireConnected(businessId);
    const session = await this.requireSession(businessId, dialogId);
    const ids = readMessageIds(body);
    const messages = await this.dialogs.listMessages(dialogId);
    const known = new Set(messages.map((message) => message.id));
    session.selectedMessageIds = [...new Set(ids.filter((id) => known.has(id)))];
    await this.store.saveSession(session);
    return this.view(session, await this.store.listByDialog(businessId, dialogId), state);
  }

  async setMode(businessId: string, dialogId: string, body: unknown): Promise<AgentSessionView> {
    const state = await this.requireConnected(businessId);
    const mode = readMode(body);
    const session = await this.requireSession(businessId, dialogId);
    session.mode = mode;
    session.pendingChoice = false;
    const phrase = mode === 'replace' ? 'Заменить счёт' : 'Выставить новый счёт';
    session.messages.push(this.message('entrepreneur', phrase));
    await this.turn(session, phrase, state);
    return this.view(session, await this.store.listByDialog(businessId, dialogId), state);
  }

  async updateDraft(businessId: string, invoiceId: string, body: unknown): Promise<InvoiceDraftView> {
    const state = await this.requireConnected(businessId);
    const invoice = await this.requireDraft(businessId, invoiceId);
    const ready = await this.catalog.load(businessId);
    const patch = readPatch(body);
    const lines = patch.lines.map((line) => this.resolveLine(line, invoice, ready.items));
    const quoted = quoteLines(lines, patch.discount);
    if (!quoted) {
      const discount = parseMoney(patch.discount);
      if (discount === null) throw new ApiException(422, 'discount_invalid', DISCOUNT_TOO_BIG_MESSAGE);
      throw new ApiException(422, 'discount_too_big', DISCOUNT_TOO_BIG_MESSAGE);
    }
    if (patch.description.length > PAYMENT_DESCRIPTION_LIMIT) {
      throw new ApiException(422, 'description_too_long', DESCRIPTION_TOO_LONG_MESSAGE);
    }
    invoice.lines = quoted.lines;
    invoice.discount = quoted.discount;
    invoice.subtotal = quoted.subtotal;
    invoice.amount = quoted.amount;
    invoice.description = patch.description || paymentDescription(quoted.lines) || invoice.description;
    invoice.receiptContact = patch.receiptContact;
    await this.store.saveInvoice(invoice);
    const session = await this.store.findSession(businessId, invoice.dialogId);
    return presentDraft(invoice, session, state.receiptsEnabled);
  }

  async confirm(businessId: string, invoiceId: string): Promise<ConfirmInvoiceResponse> {
    await this.requireConnected(businessId);
    const invoice = await this.findOwnInvoice(businessId, invoiceId);
    if (invoice.status !== 'draft') {
      return { invoice: presentInvoice(invoice), deliveryFailure: invoice.deliveryFailure, alreadyConfirmed: true };
    }
    const state = await this.yookassa.forBusiness(businessId);
    this.assertSendable(invoice, state);
    const result = await this.payments.createPayment({
      businessId,
      idempotencyKey: invoice.idempotencyKey,
      amount: invoice.amount,
      description: invoice.description,
    });
    if (!result.ok) {
      invoice.paymentError = result.message;
      await this.store.saveInvoice(invoice);
      const session = await this.store.findSession(businessId, invoice.dialogId);
      throw new ApiException(422, 'payment_failed', result.message, {
        draft: presentDraft(invoice, session, state.receiptsEnabled),
      });
    }
    const replaced = Boolean(invoice.replacesInvoiceId);
    if (invoice.replacesInvoiceId) await this.markReplaced(businessId, invoice.replacesInvoiceId);
    invoice.status = 'pending';
    invoice.paymentId = result.paymentId;
    invoice.confirmationUrl = result.confirmationUrl;
    invoice.expiresAt = result.expiresAt;
    invoice.checkedAt = new Date().toISOString();
    invoice.paymentError = null;
    invoice.stale = false;
    await this.store.saveInvoice(invoice);
    await this.store.saveIssuedLines(invoice);
    const failure = await this.sendToClient(invoice, replaced);
    invoice.deliveryFailure = failure;
    await this.store.saveInvoice(invoice);
    this.events.publish(businessId, { dialogId: invoice.dialogId });
    return { invoice: presentInvoice(invoice), deliveryFailure: failure, alreadyConfirmed: false };
  }

  async syncAll(businessId: string): Promise<SyncInvoicesResponse> {
    await this.yookassa.forBusiness(businessId);
    const invoices = await this.store.listByBusiness(businessId);
    for (const invoice of invoices) await this.refresh(invoice);
    const fresh = await this.store.listByBusiness(businessId);
    return { invoices: fresh.map(presentInvoice) };
  }

  async syncDialog(businessId: string, dialogId: string): Promise<SyncInvoicesResponse> {
    await this.yookassa.forBusiness(businessId);
    await requireOwnDialog(this.dialogs, businessId, dialogId);
    const invoices = await this.store.listByDialog(businessId, dialogId);
    for (const invoice of invoices) await this.refresh(invoice);
    const fresh = await this.store.listByDialog(businessId, dialogId);
    return { invoices: fresh.map(presentInvoice) };
  }

  async syncOne(businessId: string, invoiceId: string): Promise<DialogInvoiceView> {
    await this.yookassa.forBusiness(businessId);
    const invoice = await this.findOwnInvoice(businessId, invoiceId);
    await this.refresh(invoice);
    const fresh = await this.store.findInvoice(businessId, invoiceId);
    return presentInvoice(fresh ?? invoice);
  }

  async sendTemplate(
    businessId: string,
    dialogId: string,
    kind: 'payment-received' | 'refund',
    body: unknown,
  ): Promise<SendMessageResponse> {
    await requireOwnDialog(this.dialogs, businessId, dialogId);
    const fallback = kind === 'payment-received' ? PAYMENT_RECEIVED_TEMPLATE : REFUND_NOTICE_TEMPLATE;
    const text = readOptionalText(body, 'text') || fallback;
    return this.replies.execute(businessId, dialogId, { text });
  }

  private async turn(session: StoredSession, text: string, state: YooKassaState): Promise<void> {
    const invoices = await this.store.listByDialog(session.businessId, session.dialogId);
    const ready = await this.catalog.load(session.businessId);
    const clientText = await this.clientContext(session);
    const draft = invoices.find((invoice) => invoice.status === 'draft') ?? null;
    const folded = foldPhrase(text);
    if (draft && (this.retriesPayment(folded, draft) || (draft.lines.length > 0 && this.asksToIssue(folded) && !this.rebuilds(folded)))) {
      session.messages.push(this.message('agent', await this.payDraft(session.businessId, draft.id)));
      await this.store.saveSession(session);
      return;
    }
    const command = await this.readIntent(session.businessId, text, clientText, ready.items.map((item) => item.name));
    const planned = planDialog({
      entrepreneurText: text,
      clientText,
      catalog: ready.items,
      invoices: invoices.map(planInvoice),
      mode: session.mode,
      receiptRequired: state.receiptsEnabled,
      receiptContact: draft?.receiptContact ?? '',
      businessDescription: ready.description,
      notices: ready.notices,
      draftLineNames: draft?.lines.map((line) => line.name) ?? [],
      command,
    });
    await this.apply(session, planned, ready.items, invoices, draft);
    let reply = planned.reply;
    const shouldPay = !planned.pendingChoice
      && Boolean(planned.createDraft?.length)
      && (this.asksToIssue(folded) || command?.intent === 'issue' || folded.includes('замен'));
    if (shouldPay) {
      const fresh = await this.store.listByDialog(session.businessId, session.dialogId);
      const created = fresh.find((invoice) => invoice.status === 'draft' && invoice.lines.length > 0);
      if (created) reply = await this.payDraft(session.businessId, created.id);
    }
    session.messages.push(this.message('agent', reply));
    session.clientQuestion = planned.clientQuestion;
    session.discountHint = planned.discountHint;
    session.pendingChoice = planned.pendingChoice;
    session.matches = planned.matches;
    session.notices = ready.notices;
    if (planned.mode) session.mode = planned.mode;
    session.replacesInvoiceId = planned.mode === 'new' ? null : (planned.replacesInvoiceId ?? session.replacesInvoiceId);
    await this.store.saveSession(session);
  }

  private async apply(
    session: StoredSession,
    planned: Plan,
    catalog: CatalogRow[],
    invoices: StoredInvoice[],
    draft: StoredInvoice | null,
  ): Promise<void> {
    if (planned.removeNames.length && draft) {
      draft.lines = draft.lines.filter((line) => !planned.removeNames.includes(line.name));
      this.requote(draft);
      draft.stale = false;
      await this.store.saveInvoice(draft);
    }
    if (planned.createDraft) {
      await this.writeDraft(session, planned, catalog, draft, invoices);
    }
    if (planned.refund) {
      planned.reply = await this.readRefunds(planned, invoices);
    }
  }

  private async writeDraft(
    session: StoredSession,
    planned: Plan,
    catalog: CatalogRow[],
    draft: StoredInvoice | null,
    invoices: StoredInvoice[],
  ): Promise<void> {
    const fresh = (planned.createDraft ?? []).flatMap((plannedLine) => {
      const item = catalog.find((row) => row.id === plannedLine.catalogItemId);
      if (!item || (item.type !== 'product' && item.type !== 'service')) return [];
      if (!(VAT_RATES as readonly string[]).includes(item.vatRate)) return [];
      return [{
        catalogItemId: item.id,
        name: item.name,
        description: item.description,
        type: item.type,
        quantity: plannedLine.quantity,
        price: item.price,
        vatRate: item.vatRate as VatRate,
        manual: false,
      } satisfies QuoteLine];
    });
    const previous = planned.replacesInvoiceId
      ? invoices.find((invoice) => invoice.id === planned.replacesInvoiceId)
      : undefined;
    const incomingIds = new Set(fresh.map((line) => line.catalogItemId));
    const kept = (previous?.lines ?? []).filter((line) => !line.catalogItemId || !incomingIds.has(line.catalogItemId));
    const lines = planned.replacesInvoiceId && fresh.length === 0 ? (previous?.lines ?? []) : [...kept, ...fresh];
    const invoice = draft ?? this.blankInvoice(session);
    const discount = draft?.discount ?? '0.00';
    const quoted = quoteLines(lines, parseMoney(discount) === null ? '0.00' : discount);
    if (!quoted) return;
    invoice.lines = quoted.lines;
    invoice.discount = quoted.discount;
    invoice.subtotal = quoted.subtotal;
    invoice.amount = quoted.amount;
    invoice.description = paymentDescription(quoted.lines) || 'Счёт';
    invoice.replacesInvoiceId = planned.replacesInvoiceId;
    invoice.stale = false;
    invoice.paymentError = null;
    await this.store.saveInvoice(invoice);
  }

  private async readRefunds(planned: Plan, invoices: StoredInvoice[]): Promise<string> {
    const request = planned.refund;
    const invoice = request ? invoices.find((item) => item.id === request.invoiceId) : undefined;
    if (!invoice?.paymentId) return REFUND_ABSENT_TEXT;
    let refunds;
    try {
      refunds = await this.payments.listRefunds(invoice.businessId, invoice.paymentId);
    } catch (error) {
      if (error instanceof PaymentLookupFailed && error.disconnected) return 'ЮKassa отключена';
      return REFUND_UNAVAILABLE_TEXT;
    }
    if (!refunds.length) return REFUND_ABSENT_TEXT;
    const listed = refunds.map((refund) => `${refund.amount} ₽, ${refund.status}`).join('; ');
    const sum = refunds
      .filter((refund) => refund.status === 'succeeded')
      .reduce((total, refund) => total + (parseMoney(refund.amount) ?? 0), 0);
    if (sum <= 0) return `Возвраты: ${listed}. ${REFUND_ABSENT_TEXT}`;
    const amount = parseMoney(invoice.amount) ?? 0;
    invoice.refundedAmount = formatMoney(sum);
    invoice.status = sum >= amount ? 'refunded' : 'partially_refunded';
    invoice.checkedAt = new Date().toISOString();
    await this.store.saveInvoice(invoice);
    const text = sum >= amount ? REFUND_FULL_TEXT : REFUND_PARTIAL_TEXT;
    return `${text} ${listed}.`;
  }

  private async refresh(invoice: StoredInvoice): Promise<void> {
    if (!invoice.paymentId) return;
    if (invoice.status !== 'pending' && invoice.status !== 'replaced') return;
    let snapshot;
    try {
      snapshot = await this.payments.getPayment(invoice.businessId, invoice.paymentId);
    } catch (error) {
      if (error instanceof PaymentLookupFailed) return;
      throw error;
    }
    invoice.checkedAt = snapshot.checkedAt;
    if (snapshot.status === 'succeeded') {
      invoice.doublePaid = invoice.status === 'replaced' || invoice.doublePaid;
      invoice.status = 'paid';
    } else if (snapshot.status === 'canceled' && invoice.status === 'pending') {
      invoice.status = 'canceled';
    }
    await this.store.saveInvoice(invoice);
  }

  private async markReplaced(businessId: string, invoiceId: string): Promise<void> {
    const previous = await this.store.findInvoice(businessId, invoiceId);
    if (!previous || previous.status !== 'pending') return;
    previous.status = 'replaced';
    await this.store.saveInvoice(previous);
  }

  private async sendToClient(invoice: StoredInvoice, replaced: boolean): Promise<DeliveryFailure | null> {
    const bot = await this.bots.findByBusinessId(invoice.businessId);
    const dialog = await this.dialogs.findDialog(invoice.businessId, invoice.dialogId);
    const token = bot?.status === 'connected' && dialog?.botId === bot.id
      ? this.secrets.openOrNull(bot.tokenCiphertext)
      : null;
    if (!token || !dialog || !invoice.confirmationUrl) return 'unavailable';
    const text = invoiceClientText(invoice, replaced);
    const sentAt = new Date();
    const message = newDialogMessage(dialog, {
      updateId: null,
      direction: 'out',
      text,
      status: 'sending',
      createdAt: sentAt,
    });
    await this.dialogs.saveMessage(message);
    await this.dialogs.recordActivity(dialog.id, sentAt, false);
    const failure = await deliverText(this.telegram, token, dialog.chatId, text, {
      text: 'Оплатить',
      url: invoice.confirmationUrl,
    });
    await this.dialogs.updateDelivery(message.id, failure ? 'failed' : 'delivered', failure);
    return failure;
  }

  private assertSendable(invoice: StoredInvoice, state: YooKassaState): void {
    if (!invoice.lines.length) throw new ApiException(422, 'draft_empty', DRAFT_EMPTY_MESSAGE);
    if (!invoice.description.trim() || invoice.description.length > PAYMENT_DESCRIPTION_LIMIT) {
      throw new ApiException(422, 'description_too_long', DESCRIPTION_TOO_LONG_MESSAGE);
    }
    if (state.receiptsEnabled && !isReceiptContact(invoice.receiptContact)) {
      throw new ApiException(422, 'receipt_contact_required', RECEIPT_REQUIRED_MESSAGE);
    }
  }

  private resolveLine(line: PatchLine, invoice: StoredInvoice, catalog: CatalogRow[]): QuoteLine {
    const quantity = normalizeQuantity(line.quantity);
    if (!quantity) throw new ApiException(422, 'quantity_invalid', QUANTITY_INVALID_MESSAGE);
    if (line.catalogItemId) {
      const item = catalog.find((row) => row.id === line.catalogItemId);
      const previous = invoice.lines.find((row) => row.catalogItemId === line.catalogItemId);
      const source = item ?? previous;
      if (!source) throw new ApiException(422, 'unknown_catalog_item', UNKNOWN_ITEM_MESSAGE);
      const type = source.type === 'service' ? 'service' : 'product';
      const vat = (VAT_RATES as readonly string[]).includes(source.vatRate) ? source.vatRate as VatRate : 'none';
      const catalogPrice = item?.price ?? previous?.price ?? '0.00';
      const typed = parseMoney(line.price);
      const overridden = typed !== null && formatMoney(typed) !== catalogPrice;
      return {
        catalogItemId: line.catalogItemId,
        name: source.name,
        description: source.description,
        type,
        quantity,
        price: overridden ? formatMoney(typed as number) : catalogPrice,
        vatRate: vat,
        manual: overridden,
      };
    }
    const price = parseMoney(line.price);
    if (price === null) throw new ApiException(422, 'price_required', PRICE_REQUIRED_MESSAGE);
    if (!line.name.trim()) throw new ApiException(422, 'price_required', PRICE_REQUIRED_MESSAGE);
    const type = line.type === 'service' ? 'service' : 'product';
    const vat = (VAT_RATES as readonly string[]).includes(line.vatRate) ? line.vatRate as VatRate : 'none';
    return {
      catalogItemId: null,
      name: line.name.trim(),
      description: line.description.trim(),
      type,
      quantity,
      price: formatMoney(price),
      vatRate: vat,
      manual: true,
    };
  }

  private requote(invoice: StoredInvoice): void {
    const quoted = quoteLines(invoice.lines, invoice.discount || '0.00');
    if (!quoted) return;
    invoice.lines = quoted.lines;
    invoice.subtotal = quoted.subtotal;
    invoice.amount = quoted.amount;
    invoice.discount = quoted.discount;
    if (!invoice.description.trim()) invoice.description = paymentDescription(quoted.lines) || 'Счёт';
  }

  private async readIntent(
    businessId: string,
    entrepreneurText: string,
    clientText: string,
    names: string[],
  ): Promise<OrderCommand | null> {
    try {
      return await this.catalog.interpret(businessId, { entrepreneurText, clientText, names });
    } catch {
      return null;
    }
  }

  /** Весь текст диалога. Цену из этих реплик план не берёт. */
  private async clientContext(session: StoredSession): Promise<string> {
    const messages = await this.dialogs.listMessages(session.dialogId);
    return messages
      .filter((message) => message.text.trim())
      .map((message) => message.text)
      .join('\n');
  }

  private asksToIssue(folded: string): boolean {
    return folded.includes('выстав') || folded.includes('подтверд');
  }

  private rebuilds(folded: string): boolean {
    return folded.includes('пересоб')
      || folded.includes('собери')
      || folded.includes('собрать')
      || folded.includes('замен')
      || folded.includes('новый');
  }

  /** Следующая реплика после ошибки ЮKassa — дополнительный контекст и повтор MCP. */
  private retriesPayment(folded: string, draft: StoredInvoice): boolean {
    if (!draft.paymentError || !draft.lines.length) return false;
    if (folded.includes('возврат') || folded.includes('оплат') || folded.includes('убер') || folded.includes('удал')) return false;
    return !this.rebuilds(folded);
  }

  private async payDraft(businessId: string, invoiceId: string): Promise<string> {
    try {
      const result = await this.confirm(businessId, invoiceId);
      const link = result.invoice.confirmationUrl;
      if (result.alreadyConfirmed) {
        return link
          ? `Счёт уже создан, повторный платёж не создаётся. Ссылка на оплату: ${link}`
          : 'Счёт уже создан, повторный платёж не создаётся.';
      }
      const delivery = result.deliveryFailure
        ? 'Клиент не получил сообщение. Передайте ссылку на оплату другим способом.'
        : 'Ссылка отправлена клиенту.';
      return `Ссылка на оплату: ${link}\n${delivery}`;
    } catch (error) {
      if (error instanceof ApiException) {
        const body = error.getResponse();
        if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
          return body.message;
        }
      }
      throw error;
    }
  }

  private async view(
    session: StoredSession,
    invoices: StoredInvoice[],
    state: YooKassaState,
  ): Promise<AgentSessionView> {
    const draft = invoices.find((invoice) => invoice.status === 'draft') ?? null;
    const refund = session.refundId ? await this.store.findRefund(session.businessId, session.refundId) : null;
    return {
      id: session.id,
      dialogId: session.dialogId,
      messages: session.messages,
      draft: draft ? presentDraft(draft, session, state.receiptsEnabled) : null,
      refund: refund ? presentRefund(refund) : null,
      invoices: invoices.map(presentInvoice),
      notices: session.notices,
      clientQuestion: session.clientQuestion,
      discountHint: session.discountHint,
      pendingChoice: session.pendingChoice,
      matches: session.matches,
    };
  }

  private async requireConnected(businessId: string): Promise<YooKassaState> {
    const state = await this.yookassa.forBusiness(businessId);
    if (!state.connected) {
      throw new ApiException(409, YOOKASSA_REQUIRED_CODE, YOOKASSA_REQUIRED_MESSAGE, {
        connectPath: YOOKASSA_CONNECT_PATH,
      });
    }
    return state;
  }

  private async requireSession(businessId: string, dialogId: string): Promise<StoredSession> {
    await requireOwnDialog(this.dialogs, businessId, dialogId);
    const session = await this.store.findSession(businessId, dialogId);
    if (!session) throw new ApiException(404, 'session_not_found', SESSION_REQUIRED_MESSAGE);
    return session;
  }

  private async requireDraft(businessId: string, invoiceId: string): Promise<StoredInvoice> {
    const invoice = await this.findOwnInvoice(businessId, invoiceId);
    if (invoice.status !== 'draft') {
      throw new ApiException(409, 'invoice_not_draft', 'Счёт уже отправлен, черновик изменить нельзя');
    }
    return invoice;
  }

  private async findOwnInvoice(businessId: string, invoiceId: string): Promise<StoredInvoice> {
    const invoice = UUID_PATTERN.test(invoiceId)
      ? await this.store.findInvoice(businessId, invoiceId)
      : null;
    if (!invoice) throw new ApiException(404, 'invoice_not_found', INVOICE_NOT_FOUND_MESSAGE);
    return invoice;
  }

  private blankSession(businessId: string, dialogId: string): StoredSession {
    return {
      id: randomUUID(),
      businessId,
      dialogId,
      mode: null,
      replacesInvoiceId: null,
      selectedMessageIds: [],
      messages: [],
      matches: [],
      clientQuestion: null,
      discountHint: null,
      pendingChoice: false,
      notices: [],
      refundId: null,
    };
  }

  private blankInvoice(session: StoredSession): StoredInvoice {
    return {
      id: randomUUID(),
      businessId: session.businessId,
      dialogId: session.dialogId,
      status: 'draft',
      description: '',
      discount: '0.00',
      subtotal: '0.00',
      amount: '0.00',
      receiptContact: '',
      replacesInvoiceId: null,
      idempotencyKey: randomUUID(),
      paymentId: null,
      confirmationUrl: null,
      expiresAt: null,
      checkedAt: null,
      stale: false,
      deliveryFailure: null,
      doublePaid: false,
      paymentError: null,
      refundedAmount: '0.00',
      lines: [],
      createdAt: new Date().toISOString(),
    };
  }

  private message(role: 'entrepreneur' | 'agent', text: string) {
    return { id: randomUUID(), role, text, createdAt: new Date().toISOString() };
  }
}

function planInvoice(invoice: StoredInvoice) {
  return {
    id: invoice.id,
    description: invoice.description,
    amount: invoice.amount,
    status: invoice.status,
    checkedAt: invoice.checkedAt,
    doublePaid: invoice.doublePaid,
    lines: invoice.lines.map((line) => ({ name: line.name })),
  };
}

interface PatchLine {
  catalogItemId: string | null;
  name: string;
  description: string;
  type: string;
  quantity: string;
  price: string;
  vatRate: string;
}

function foldPhrase(text: string): string {
  return text.toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
}

function readText(body: unknown): string {
  const text = isRecord(body) && typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) throw new ApiException(422, 'message_empty', MESSAGE_EMPTY_MESSAGE);
  return text;
}

function readOptionalText(body: unknown, key: string): string {
  if (!isRecord(body)) return '';
  const value = body[key];
  return typeof value === 'string' ? value.trim() : '';
}

function readMessageIds(body: unknown): string[] {
  if (!isRecord(body) || !Array.isArray(body.messageIds)) {
    throw new ApiException(422, 'context_invalid', 'Выберите сообщения');
  }
  return body.messageIds.filter((id): id is string => typeof id === 'string');
}

function readMode(body: unknown): 'new' | 'replace' {
  const mode = isRecord(body) ? body.mode : null;
  if (mode !== 'new' && mode !== 'replace') {
    throw new ApiException(422, 'mode_invalid', 'Выберите: новый счёт или замена');
  }
  return mode;
}

function readPatch(body: unknown): {
  lines: PatchLine[];
  discount: string;
  description: string;
  receiptContact: string;
} {
  if (!isRecord(body) || !Array.isArray(body.lines)) {
    throw new ApiException(422, 'draft_invalid', 'Проверьте позиции черновика');
  }
  const discount = typeof body.discount === 'string' ? body.discount : '0.00';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const receiptContact = typeof body.receiptContact === 'string' ? body.receiptContact.trim() : '';
  const lines = body.lines.map((entry) => {
    const line = isRecord(entry) ? entry : {};
    return {
      catalogItemId: typeof line.catalogItemId === 'string' ? line.catalogItemId : null,
      name: typeof line.name === 'string' ? line.name : '',
      description: typeof line.description === 'string' ? line.description : '',
      type: typeof line.type === 'string' ? line.type : '',
      quantity: typeof line.quantity === 'string' ? line.quantity : String(line.quantity ?? ''),
      price: typeof line.price === 'string' ? line.price : String(line.price ?? ''),
      vatRate: typeof line.vatRate === 'string' ? line.vatRate : '',
    };
  });
  return { lines, discount, description, receiptContact };
}

import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { BotModule } from '../bot/bot.module';
import { BusinessModule } from '../business/business.module';
import { IssuedInvoiceLineOrm } from '../business/infrastructure/persistence/issued-invoice-line.orm-entity';
import { AgentDialog } from './application/agent-dialog';
import { AGENT_CATALOG, CATALOG_SOURCE, ReadyCatalogSource } from './application/catalog-source';
import { DialogInvoiceQuery, MarkDraftsStale } from './application/dialog-invoice-query';
import { INVOICE_STORE } from './application/invoice-repository';
import { PAYMENT_GATEWAY } from './application/payment-gateway';
import { YooKassaModule } from '../yookassa/yookassa.module';
import { InvoicesController } from './http/invoices.controller';
import { HttpAgentCatalog } from './infrastructure/http-agent-catalog';
import { McpPaymentGateway } from './infrastructure/mcp-payment-gateway';
import { AgentMessageOrm } from './infrastructure/persistence/agent-message.orm-entity';
import { AgentSessionOrm } from './infrastructure/persistence/agent-session.orm-entity';
import { InvoiceLineOrm } from './infrastructure/persistence/invoice-line.orm-entity';
import { InvoiceOrm } from './infrastructure/persistence/invoice.orm-entity';
import { RefundLineOrm } from './infrastructure/persistence/refund-line.orm-entity';
import { RefundOrm } from './infrastructure/persistence/refund.orm-entity';
import { TypeOrmInvoiceStore } from './infrastructure/typeorm-invoice-store';

@Module({
  imports: [
    AuthModule,
    BusinessModule,
    forwardRef(() => BotModule),
    YooKassaModule,
    TypeOrmModule.forFeature([
      InvoiceOrm,
      InvoiceLineOrm,
      RefundOrm,
      RefundLineOrm,
      AgentSessionOrm,
      AgentMessageOrm,
      IssuedInvoiceLineOrm,
    ]),
  ],
  controllers: [InvoicesController],
  providers: [
    AgentDialog,
    ReadyCatalogSource,
    DialogInvoiceQuery,
    MarkDraftsStale,
    TypeOrmInvoiceStore,
    McpPaymentGateway,
    HttpAgentCatalog,
    { provide: INVOICE_STORE, useExisting: TypeOrmInvoiceStore },
    { provide: PAYMENT_GATEWAY, useExisting: McpPaymentGateway },
    { provide: CATALOG_SOURCE, useExisting: ReadyCatalogSource },
    { provide: AGENT_CATALOG, useExisting: HttpAgentCatalog },
  ],
  exports: [DialogInvoiceQuery, MarkDraftsStale, YooKassaModule],
})
export class InvoicesModule {}

import { Body, Controller, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../auth/domain/current-user';
import { AuthUser } from '../../auth/http/auth-user.decorator';
import { SessionGuard } from '../../auth/http/session.guard';
import { BusinessLookup } from '../../business/business-lookup';
import { AgentDialog } from '../application/agent-dialog';

@Controller()
@UseGuards(SessionGuard)
export class InvoicesController {
  constructor(
    private readonly lookup: BusinessLookup,
    private readonly agent: AgentDialog,
  ) {}

  @Post('dialogs/:id/agent/session')
  @HttpCode(200)
  async open(@AuthUser() user: CurrentUser, @Param('id') id: string) {
    return this.agent.open(await this.lookup.idForUser(user.id), id);
  }

  @Post('dialogs/:id/agent/messages')
  @HttpCode(200)
  async message(@AuthUser() user: CurrentUser, @Param('id') id: string, @Body() body: unknown) {
    return this.agent.post(await this.lookup.idForUser(user.id), id, body);
  }

  @Post('dialogs/:id/agent/context')
  @HttpCode(200)
  async context(@AuthUser() user: CurrentUser, @Param('id') id: string, @Body() body: unknown) {
    return this.agent.addContext(await this.lookup.idForUser(user.id), id, body);
  }

  @Post('dialogs/:id/agent/mode')
  @HttpCode(200)
  async mode(@AuthUser() user: CurrentUser, @Param('id') id: string, @Body() body: unknown) {
    return this.agent.setMode(await this.lookup.idForUser(user.id), id, body);
  }

  @Post('dialogs/:id/invoices/sync')
  @HttpCode(200)
  async syncDialog(@AuthUser() user: CurrentUser, @Param('id') id: string) {
    return this.agent.syncDialog(await this.lookup.idForUser(user.id), id);
  }

  @Post('dialogs/:id/templates/payment-received')
  @HttpCode(200)
  async paymentReceived(@AuthUser() user: CurrentUser, @Param('id') id: string, @Body() body: unknown) {
    return this.agent.sendTemplate(await this.lookup.idForUser(user.id), id, 'payment-received', body);
  }

  @Post('dialogs/:id/templates/refund')
  @HttpCode(200)
  async refundNotice(@AuthUser() user: CurrentUser, @Param('id') id: string, @Body() body: unknown) {
    return this.agent.sendTemplate(await this.lookup.idForUser(user.id), id, 'refund', body);
  }

  @Patch('invoices/:id')
  async update(@AuthUser() user: CurrentUser, @Param('id') id: string, @Body() body: unknown) {
    return this.agent.updateDraft(await this.lookup.idForUser(user.id), id, body);
  }

  @Post('invoices/sync')
  @HttpCode(200)
  async syncAll(@AuthUser() user: CurrentUser) {
    return this.agent.syncAll(await this.lookup.idForUser(user.id));
  }

  @Post('invoices/:id/sync')
  @HttpCode(200)
  async syncOne(@AuthUser() user: CurrentUser, @Param('id') id: string) {
    return this.agent.syncOne(await this.lookup.idForUser(user.id), id);
  }

  @Post('invoices/:id/confirm')
  @HttpCode(200)
  async confirm(@AuthUser() user: CurrentUser, @Param('id') id: string) {
    return this.agent.confirm(await this.lookup.idForUser(user.id), id);
  }

  @Post('refunds/:id/confirm')
  @HttpCode(200)
  async confirmRefund(@AuthUser() user: CurrentUser, @Param('id') id: string, @Body() body: unknown) {
    return this.agent.confirmRefund(await this.lookup.idForUser(user.id), id, body);
  }
}

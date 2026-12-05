import { Body, Controller, Get, HttpCode, Param, Post, Sse, UseGuards } from '@nestjs/common';
import { from, switchMap } from 'rxjs';
import { CurrentUser } from '../../auth/domain/current-user';
import { AuthUser } from '../../auth/http/auth-user.decorator';
import { SessionGuard } from '../../auth/http/session.guard';
import { BusinessLookup } from '../../business/business-lookup';
import { DialogEvents } from '../application/dialog-events';
import { GetDialog } from '../application/get-dialog';
import { ListDialogs } from '../application/list-dialogs';
import { ReadDialog } from '../application/read-dialog';
import { SendReply } from '../application/send-reply';

@Controller('dialogs')
@UseGuards(SessionGuard)
export class DialogsController {
  constructor(
    private readonly lookup: BusinessLookup,
    private readonly listDialogs: ListDialogs,
    private readonly getDialog: GetDialog,
    private readonly readDialog: ReadDialog,
    private readonly sendReply: SendReply,
    private readonly events: DialogEvents,
  ) {}

  @Get()
  async list(@AuthUser() user: CurrentUser) {
    const businessId = await this.lookup.idForUser(user.id);
    return this.listDialogs.execute(businessId);
  }

  @Sse('events')
  stream(@AuthUser() user: CurrentUser) {
    return from(this.lookup.idForUser(user.id)).pipe(
      switchMap((businessId) => this.events.stream(businessId)),
    );
  }

  @Get(':id')
  async show(@AuthUser() user: CurrentUser, @Param('id') id: string) {
    const businessId = await this.lookup.idForUser(user.id);
    return this.getDialog.execute(businessId, id);
  }

  @Post(':id/read')
  @HttpCode(200)
  async read(@AuthUser() user: CurrentUser, @Param('id') id: string) {
    const businessId = await this.lookup.idForUser(user.id);
    return this.readDialog.execute(businessId, id);
  }

  @Post(':id/messages')
  @HttpCode(200)
  async send(@AuthUser() user: CurrentUser, @Param('id') id: string, @Body() body: unknown) {
    const businessId = await this.lookup.idForUser(user.id);
    return this.sendReply.execute(businessId, id, body);
  }
}

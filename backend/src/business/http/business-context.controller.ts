import { Body, Controller, Get, HttpCode, Put, Sse, UseGuards } from '@nestjs/common';
import { from, switchMap } from 'rxjs';
import { CurrentUser } from '../../auth/domain/current-user';
import { AuthUser } from '../../auth/http/auth-user.decorator';
import { SessionGuard } from '../../auth/http/session.guard';
import { ContextEvents } from '../application/context-events';
import { GetBusinessContext } from '../application/get-business-context';
import { SaveBusinessContext } from '../application/save-business-context';
import { BusinessLookup } from '../business-lookup';

@Controller('business')
@UseGuards(SessionGuard)
export class BusinessContextController {
  constructor(
    private readonly lookup: BusinessLookup,
    private readonly saveContext: SaveBusinessContext,
    private readonly getContext: GetBusinessContext,
    private readonly contextEvents: ContextEvents,
  ) {}

  @Get('context')
  async show(@AuthUser() user: CurrentUser) {
    const businessId = await this.lookup.idForUser(user.id);
    return this.getContext.execute(businessId);
  }

  @Put('context')
  @HttpCode(202)
  async save(@AuthUser() user: CurrentUser, @Body() body: unknown) {
    const businessId = await this.lookup.idForUser(user.id);
    return this.saveContext.execute(businessId, body);
  }

  @Sse('context/events')
  stream(@AuthUser() user: CurrentUser) {
    return from(this.lookup.idForUser(user.id)).pipe(
      switchMap((businessId) =>
        this.contextEvents.stream(businessId, () => this.getContext.readySignal(businessId)),
      ),
    );
  }
}

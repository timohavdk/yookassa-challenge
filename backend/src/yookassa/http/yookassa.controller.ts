import { Body, Controller, Get, HttpCode, Post, Sse, UseGuards } from '@nestjs/common';
import { from, switchMap } from 'rxjs';
import { CurrentUser } from '../../auth/domain/current-user';
import { AuthUser } from '../../auth/http/auth-user.decorator';
import { SessionGuard } from '../../auth/http/session.guard';
import { BusinessLookup } from '../../business/business-lookup';
import { GetYooKassa } from '../application/get-yookassa';
import { SaveYooKassa } from '../application/save-yookassa';
import { VerifyYooKassa } from '../application/verify-yookassa';
import { YooKassaEvents } from '../application/yookassa-events';

@Controller('yookassa')
@UseGuards(SessionGuard)
export class YooKassaController {
  constructor(
    private readonly lookup: BusinessLookup,
    private readonly verifyShop: VerifyYooKassa,
    private readonly saveShop: SaveYooKassa,
    private readonly getShop: GetYooKassa,
    private readonly events: YooKassaEvents,
  ) {}

  @Get()
  async show(@AuthUser() user: CurrentUser) {
    return this.getShop.execute(await this.lookup.idForUser(user.id));
  }

  @Post('verify')
  @HttpCode(200)
  async verify(@AuthUser() user: CurrentUser, @Body() body: unknown) {
    return this.verifyShop.execute(await this.lookup.idForUser(user.id), body);
  }

  @Post()
  @HttpCode(200)
  async save(@AuthUser() user: CurrentUser, @Body() body: unknown) {
    return this.saveShop.execute(await this.lookup.idForUser(user.id), body);
  }

  @Sse('events')
  stream(@AuthUser() user: CurrentUser) {
    return from(this.lookup.idForUser(user.id)).pipe(
      switchMap((businessId) => this.events.stream(businessId)),
    );
  }
}

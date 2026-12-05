import { Body, Controller, Delete, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../auth/domain/current-user';
import { AuthUser } from '../../auth/http/auth-user.decorator';
import { SessionGuard } from '../../auth/http/session.guard';
import { BusinessLookup } from '../../business/business-lookup';
import { ConnectBot } from '../application/connect-bot';
import { DisconnectBot } from '../application/disconnect-bot';
import { GetBot } from '../application/get-bot';
import { VerifyBot } from '../application/verify-bot';

@Controller('bot')
@UseGuards(SessionGuard)
export class BotController {
  constructor(
    private readonly lookup: BusinessLookup,
    private readonly verifyBot: VerifyBot,
    private readonly connectBot: ConnectBot,
    private readonly disconnectBot: DisconnectBot,
    private readonly getBot: GetBot,
  ) {}

  @Get()
  async show(@AuthUser() user: CurrentUser) {
    const businessId = await this.lookup.idForUser(user.id);
    return this.getBot.execute(businessId);
  }

  @Post('verify')
  @HttpCode(200)
  async verify(@AuthUser() user: CurrentUser, @Body() body: unknown) {
    const businessId = await this.lookup.idForUser(user.id);
    return this.verifyBot.execute(businessId, body);
  }

  @Post()
  @HttpCode(200)
  async connect(@AuthUser() user: CurrentUser, @Body() body: unknown) {
    const businessId = await this.lookup.idForUser(user.id);
    return this.connectBot.execute(businessId, body);
  }

  @Delete()
  @HttpCode(200)
  async disconnect(@AuthUser() user: CurrentUser) {
    const businessId = await this.lookup.idForUser(user.id);
    return this.disconnectBot.execute(businessId);
  }
}

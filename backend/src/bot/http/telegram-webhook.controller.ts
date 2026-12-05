import { Body, Controller, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { ReceiveTelegramUpdate } from '../application/receive-update';

@Controller('telegram/webhook')
export class TelegramWebhookController {
  constructor(private readonly receiveUpdate: ReceiveTelegramUpdate) {}

  @Post(':botId')
  @HttpCode(200)
  async receive(
    @Param('botId') botId: string,
    @Headers('x-telegram-bot-api-secret-token') secret: string | string[] | undefined,
    @Body() body: unknown,
  ) {
    const header = Array.isArray(secret) ? secret[0] : secret;
    await this.receiveUpdate.execute(botId, header, body);
    return { ok: true };
  }
}

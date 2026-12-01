import { Controller, Get, Query } from '@nestjs/common';
import { ApiException } from '../common/api.exception';
import { MailService } from '../mail/mail.service';

@Controller('dev')
export class DevMailboxController {
  constructor(private readonly mail: MailService) {}

  @Get('mailbox')
  get(@Query('email') email?: string) {
    const message = this.mail.getLast(email ?? '');
    if (!message) {
      throw new ApiException(404, 'not_found', 'Письмо не найдено');
    }
    return message;
  }
}

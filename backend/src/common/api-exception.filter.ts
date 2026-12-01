import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthFailure, AuthFailureCode } from '../auth/domain/auth-failure';
import { MailDeliveryFailed } from '../mail/mail-delivery-failed';

function authStatus(code: AuthFailureCode): number {
  switch (code) {
    case 'email_invalid':
    case 'password_invalid':
      return 422;
    case 'email_taken':
      return 409;
    case 'token_invalid':
      return 410;
    case 'email_not_verified':
      return 403;
    case 'rate_limited':
      return 429;
    case 'invalid_credentials':
    case 'unauthorized':
      return 401;
  }
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof AuthFailure) {
      const body: Record<string, unknown> = {
        code: exception.code,
        message: exception.message,
      };
      if (exception.retryAfterSeconds !== undefined) {
        body.retryAfterSeconds = exception.retryAfterSeconds;
      }
      response.status(authStatus(exception.code)).json(body);
      return;
    }

    if (exception instanceof MailDeliveryFailed) {
      response.status(502).json({
        code: 'mail_failed',
        message: 'Не удалось отправить письмо',
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null && 'code' in body) {
        response.status(status).json(body);
        return;
      }
      const message =
        typeof body === 'string'
          ? body
          : String((body as { message?: unknown }).message ?? 'Ошибка');
      response.status(status).json({ code: 'error', message });
      return;
    }

    console.error(exception);
    response.status(500).json({
      code: 'internal_error',
      message: 'Внутренняя ошибка',
    });
  }
}

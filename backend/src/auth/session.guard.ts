import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiException } from '../common/api.exception';
import { User } from './entities/user.entity';
import { readSessionCookie } from './cookie';
import { AuthService } from './auth.service';

export type AuthedRequest = Request & { user: User };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const user = await this.auth.authenticate(readSessionCookie(req));
    if (!user) {
      throw new ApiException(401, 'unauthorized', 'Требуется авторизация');
    }
    req.user = user;
    return true;
  }
}

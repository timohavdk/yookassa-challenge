import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AuthFailure } from '../domain/auth-failure';
import { UNAUTHORIZED } from '../domain/messages';
import { AuthenticateSession } from '../application/authenticate-session';
import { readSessionCookie } from '../cookie';
import { AuthenticatedRequest } from './auth-user.decorator';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly authenticate: AuthenticateSession) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const currentUser = await this.authenticate.execute(readSessionCookie(request));
    if (!currentUser) throw new AuthFailure('unauthorized', UNAUTHORIZED);
    request.currentUser = currentUser;
    return true;
  }
}

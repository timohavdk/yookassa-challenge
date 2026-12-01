import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../domain/current-user';

export type AuthenticatedRequest = Request & { currentUser: CurrentUser };

export const AuthUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): CurrentUser => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return request.currentUser;
  },
);

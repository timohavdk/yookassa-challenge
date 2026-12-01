import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  clearSessionCookie,
  readSessionCookie,
  setSessionCookie,
} from './cookie';
import { AuthService } from './auth.service';
import { AuthedRequest, SessionGuard } from './session.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @HttpCode(201)
  register(@Body() body: Record<string, unknown>) {
    return this.auth.register(body);
  }

  @Post('verify-email/resend')
  @HttpCode(200)
  resend(@Body() body: Record<string, unknown>) {
    return this.auth.resendVerification(body);
  }

  @Post('verify-email')
  @HttpCode(200)
  async verify(
    @Body() body: Record<string, unknown>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.verifyEmail(body);
    setSessionCookie(res, result.sessionToken);
    return {
      email: result.email,
      onboardingCompleted: result.onboardingCompleted,
    };
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: Record<string, unknown>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(body);
    setSessionCookie(res, result.sessionToken);
    return {
      email: result.email,
      onboardingCompleted: result.onboardingCompleted,
    };
  }

  @Post('password-reset')
  @HttpCode(200)
  requestReset(@Body() body: Record<string, unknown>) {
    return this.auth.requestPasswordReset(body);
  }

  @Post('password-reset/confirm')
  @HttpCode(200)
  async confirmReset(
    @Body() body: Record<string, unknown>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.confirmPasswordReset(body);
    setSessionCookie(res, result.sessionToken);
    return {
      email: result.email,
      onboardingCompleted: result.onboardingCompleted,
    };
  }

  @Post('logout')
  @HttpCode(200)
  async logout(
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(readSessionCookie(req));
    clearSessionCookie(res);
    return { ok: true };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@Req() req: AuthedRequest) {
    return {
      email: req.user.email,
      onboardingCompleted: req.user.onboardingCompleted,
    };
  }
}

import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { APP_CONFIG, AppConfig } from '../../config/app-config';
import { ConfirmPasswordReset } from '../application/confirm-password-reset';
import { LoginUser } from '../application/login-user';
import { LogoutSession } from '../application/logout-session';
import { SessionResult } from '../application/messages';
import { RegisterUser } from '../application/register-user';
import { RequestPasswordReset } from '../application/request-password-reset';
import { ResendVerification } from '../application/resend-verification';
import { VerifyEmail } from '../application/verify-email';
import { clearSessionCookie, readSessionCookie, setSessionCookie } from '../cookie';
import { ConfirmPasswordResetDto, EmailDto, LoginDto, RegisterDto, VerifyEmailDto } from './auth.dto';
import { AuthUser } from './auth-user.decorator';
import { CurrentUser } from '../domain/current-user';
import { SessionGuard } from './session.guard';

function publicUser(result: SessionResult) {
  return {
    email: result.email,
    onboardingCompleted: result.onboardingCompleted,
  };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly registerUser: RegisterUser,
    private readonly resendVerification: ResendVerification,
    private readonly verifyEmail: VerifyEmail,
    private readonly loginUser: LoginUser,
    private readonly requestPasswordReset: RequestPasswordReset,
    private readonly confirmPasswordReset: ConfirmPasswordReset,
    private readonly logoutSession: LogoutSession,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post('register')
  @HttpCode(201)
  register(@Body() body: RegisterDto) {
    return this.registerUser.execute(body);
  }

  @Post('verify-email/resend')
  @HttpCode(200)
  resend(@Body() body: EmailDto) {
    return this.resendVerification.execute(body);
  }

  @Post('verify-email')
  @HttpCode(200)
  async verify(
    @Body() body: VerifyEmailDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.verifyEmail.execute(body);
    setSessionCookie(res, result.sessionToken, this.config);
    return publicUser(result);
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.loginUser.execute(body);
    setSessionCookie(res, result.sessionToken, this.config);
    return publicUser(result);
  }

  @Post('password-reset')
  @HttpCode(200)
  requestReset(@Body() body: EmailDto) {
    return this.requestPasswordReset.execute(body);
  }

  @Post('password-reset/confirm')
  @HttpCode(200)
  async confirmReset(
    @Body() body: ConfirmPasswordResetDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.confirmPasswordReset.execute(body);
    setSessionCookie(res, result.sessionToken, this.config);
    return publicUser(result);
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.logoutSession.execute(readSessionCookie(req));
    clearSessionCookie(res, this.config);
    return { ok: true };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@AuthUser() user: CurrentUser) {
    return {
      email: user.email,
      onboardingCompleted: user.onboardingCompleted,
    };
  }
}

import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/domain/current-user';
import { AuthUser } from '../auth/http/auth-user.decorator';
import { SessionGuard } from '../auth/http/session.guard';
import { GetOnboardingStatus } from './get-onboarding-status';

@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly getOnboardingStatus: GetOnboardingStatus) {}

  @Get('status')
  @UseGuards(SessionGuard)
  status(@AuthUser() user: CurrentUser) {
    return this.getOnboardingStatus.execute(user);
  }
}

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GetOnboardingStatus } from './get-onboarding-status';
import { OnboardingController } from './onboarding.controller';

@Module({
  imports: [AuthModule],
  controllers: [OnboardingController],
  providers: [GetOnboardingStatus],
})
export class OnboardingModule {}

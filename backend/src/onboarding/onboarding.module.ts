import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BotModule } from '../bot/bot.module';
import { BusinessModule } from '../business/business.module';
import { GetOnboardingStatus } from './get-onboarding-status';
import { OnboardingController } from './onboarding.controller';

@Module({
  imports: [AuthModule, BusinessModule, BotModule],
  controllers: [OnboardingController],
  providers: [GetOnboardingStatus],
})
export class OnboardingModule {}

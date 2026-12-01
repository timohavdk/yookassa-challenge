import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthedRequest, SessionGuard } from '../auth/session.guard';

@Controller('onboarding')
export class OnboardingController {
  @Get('status')
  @UseGuards(SessionGuard)
  status(@Req() req: AuthedRequest) {
    return {
      completed: req.user.onboardingCompleted,
      steps: [
        { id: 'context', done: false },
        { id: 'bot', done: false },
        { id: 'yookassa', done: false },
      ],
    };
  }
}

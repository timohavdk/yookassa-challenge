import { Injectable } from '@nestjs/common';
import { CurrentUser } from '../auth/domain/current-user';

@Injectable()
export class GetOnboardingStatus {
  execute(user: CurrentUser) {
    return {
      completed: user.onboardingCompleted,
      steps: [
        { id: 'context', done: false },
        { id: 'bot', done: false },
        { id: 'yookassa', done: false },
      ],
    };
  }
}

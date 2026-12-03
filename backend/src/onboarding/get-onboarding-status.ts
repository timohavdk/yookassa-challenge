import { Injectable } from '@nestjs/common';
import { CurrentUser } from '../auth/domain/current-user';
import { ReadyContextQuery } from '../business/ready-context.query';

@Injectable()
export class GetOnboardingStatus {
  constructor(private readonly readyContext: ReadyContextQuery) {}

  async execute(user: CurrentUser) {
    const contextReady = await this.readyContext.forUser(user.id);
    return {
      completed: user.onboardingCompleted,
      steps: [
        { id: 'context', done: contextReady },
        { id: 'bot', done: false },
        { id: 'yookassa', done: false },
      ],
    };
  }
}

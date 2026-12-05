import { Injectable } from '@nestjs/common';
import { CurrentUser } from '../auth/domain/current-user';
import { BotReadiness } from '../bot/application/bot-readiness';
import { ReadyContextQuery } from '../business/ready-context.query';
import { YooKassaChecklist } from '../yookassa/application/yookassa-checklist';

@Injectable()
export class GetOnboardingStatus {
  constructor(
    private readonly readyContext: ReadyContextQuery,
    private readonly botReadiness: BotReadiness,
    private readonly yookassa: YooKassaChecklist,
  ) {}

  async execute(user: CurrentUser) {
    const [contextReady, botReady, yookassaReady] = await Promise.all([
      this.readyContext.forUser(user.id),
      this.botReadiness.forUser(user.id),
      this.yookassa.forUser(user.id),
    ]);
    return {
      completed: user.onboardingCompleted,
      steps: [
        { id: 'context', done: contextReady },
        { id: 'bot', done: botReady },
        { id: 'yookassa', done: yookassaReady },
      ],
    };
  }
}

import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { BusinessEvents } from '../../common/business-events';
import { CONTEXT_READY_EVENT, ContextReadyEvent } from '../contract';
import { ContextEventBus } from './context-repository';

@Injectable()
export class ContextEvents extends BusinessEvents<ContextReadyEvent> implements ContextEventBus {
  stream(
    businessId: string,
    current: () => Promise<ContextReadyEvent | null>,
  ): Observable<{ data: ContextReadyEvent; type: string }> {
    return new Observable((subscriber) => {
      let active = true;
      const push = (event: ContextReadyEvent) => {
        subscriber.next({ type: CONTEXT_READY_EVENT, data: event });
      };
      const unsubscribe = this.subscribe(businessId, push);
      void current().then((event) => {
        if (active && event) push(event);
      });
      return () => {
        active = false;
        unsubscribe();
      };
    });
  }
}

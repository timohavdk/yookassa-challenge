import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { BusinessEvents } from '../../common/business-events';
import { YOOKASSA_CHANGED_EVENT, YooKassaChangedEvent } from '../contract';

@Injectable()
export class YooKassaEvents extends BusinessEvents<YooKassaChangedEvent> {
  stream(businessId: string): Observable<{ type: string; data: YooKassaChangedEvent }> {
    return new Observable((subscriber) => this.subscribe(businessId, (event) => {
      subscriber.next({ type: YOOKASSA_CHANGED_EVENT, data: event });
    }));
  }
}

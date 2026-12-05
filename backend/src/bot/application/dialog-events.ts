import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { BusinessEvents } from '../../common/business-events';
import { DIALOG_CHANGED_EVENT, DialogChangedEvent } from '../contract';

@Injectable()
export class DialogEvents extends BusinessEvents<DialogChangedEvent> {
  stream(businessId: string): Observable<{ type: string; data: DialogChangedEvent }> {
    return new Observable((subscriber) => this.subscribe(businessId, (event) => {
      subscriber.next({ type: DIALOG_CHANGED_EVENT, data: event });
    }));
  }
}

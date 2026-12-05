import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { DIALOG_CHANGED_EVENT, DialogChangedEvent } from '../contract';

type DialogListener = (event: DialogChangedEvent) => void;

/** Realtime для открытых страниц сервиса: события только своего бизнеса. */
@Injectable()
export class DialogEvents {
  private readonly listeners = new Map<string, Set<DialogListener>>();

  publish(businessId: string, event: DialogChangedEvent): void {
    for (const listener of this.listeners.get(businessId) ?? []) listener(event);
  }

  subscribe(businessId: string, listener: DialogListener): () => void {
    const group = this.listeners.get(businessId) ?? new Set<DialogListener>();
    group.add(listener);
    this.listeners.set(businessId, group);
    return () => {
      group.delete(listener);
      if (group.size === 0) this.listeners.delete(businessId);
    };
  }

  stream(businessId: string): Observable<{ type: string; data: DialogChangedEvent }> {
    return new Observable((subscriber) => this.subscribe(businessId, (event) => {
      subscriber.next({ type: DIALOG_CHANGED_EVENT, data: event });
    }));
  }
}

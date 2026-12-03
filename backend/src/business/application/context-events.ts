import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { CONTEXT_READY_EVENT, ContextReadyEvent } from '../contract';
import { ContextEventBus } from './context-repository';

type ReadyListener = (event: ContextReadyEvent) => void;

@Injectable()
export class ContextEvents implements ContextEventBus {
  private readonly listeners = new Map<string, Set<ReadyListener>>();

  publish(businessId: string, event: ContextReadyEvent): void {
    for (const listener of this.listeners.get(businessId) ?? []) listener(event);
  }

  subscribe(businessId: string, listener: ReadyListener): () => void {
    const group = this.listeners.get(businessId) ?? new Set<ReadyListener>();
    group.add(listener);
    this.listeners.set(businessId, group);
    return () => {
      group.delete(listener);
      if (group.size === 0) this.listeners.delete(businessId);
    };
  }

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

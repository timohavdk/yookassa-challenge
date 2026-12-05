type Listener<T> = (event: T) => void;

/** Подписки живут в памяти процесса и разделены по бизнесу. */
export class BusinessEvents<T> {
  private readonly listeners = new Map<string, Set<Listener<T>>>();

  publish(businessId: string, event: T): void {
    for (const listener of this.listeners.get(businessId) ?? []) listener(event);
  }

  subscribe(businessId: string, listener: Listener<T>): () => void {
    const group = this.listeners.get(businessId) ?? new Set<Listener<T>>();
    group.add(listener);
    this.listeners.set(businessId, group);
    return () => {
      group.delete(listener);
      if (group.size === 0) this.listeners.delete(businessId);
    };
  }
}

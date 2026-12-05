import type { NexusEvent } from '@nexus/shared';

type Subscriber = (event: NexusEvent) => void;

class EventBus {
  private subscribers: Set<Subscriber> = new Set();

  subscribe(fn: Subscriber): () => void {
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }

  publish(event: NexusEvent): void {
    for (const fn of this.subscribers) {
      try {
        fn(event);
      } catch {
        // subscriber errors don't propagate
      }
    }
  }
}

export const eventBus = new EventBus();

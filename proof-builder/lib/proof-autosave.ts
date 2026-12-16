/**
 * Saves the latest value after a pause in typing. One save runs at a time; anything that changes
 * meanwhile is saved straight after it, so an older save can never land on top of newer work.
 */
export type SaveState = "pending" | "saving" | "saved" | "failed";

export interface SaveQueue<T> {
  change(value: T): void;
  /** Saves whatever is waiting now. Resolves once nothing newer is left, and rejects if a save fails. */
  flush(): Promise<void>;
  dispose(): void;
}

export function createSaveQueue<T>({ delay, save, onState }: { delay: number; save: (value: T) => Promise<unknown>; onState: (state: SaveState, error?: unknown) => void }): SaveQueue<T> {
  let waiting: { value: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | null = null;

  async function drain(): Promise<void> {
    while (waiting) {
      const next: { value: T } = waiting;
      waiting = null;
      onState("saving");
      try {
        await save(next.value);
      } catch (error) {
        // Keep the work for the next try, unless something newer has already replaced it.
        waiting ??= next;
        onState("failed", error);
        throw error;
      }
    }
    onState("saved");
  }

  function flush(): Promise<void> {
    clearTimeout(timer);
    if (running) return running;
    if (!waiting) return Promise.resolve();
    running = drain().finally(() => { running = null; });
    return running;
  }

  return {
    change(value) {
      waiting = { value };
      // A running save picks this up when it finishes.
      if (running) return;
      onState("pending");
      clearTimeout(timer);
      timer = setTimeout(() => { flush().catch(() => { /* reported through onState */ }); }, delay);
    },
    flush,
    dispose() { clearTimeout(timer); waiting = null; },
  };
}

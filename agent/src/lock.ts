/** One-at-a-time async lock: each `run` starts after the previous one settles. */
export class Mutex {
  private tail: Promise<void> = Promise.resolve();
  private count = 0;
  /** Running plus queued. */
  get pending(): number {
    return this.count;
  }
  run<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((r) => (release = r));
    this.count++;
    return prev.then(fn).finally(() => {
      this.count--;
      release();
    });
  }
}

/**
 * The executor has one nonce stream. Keeper transactions (jobs.ts) and gas starters (starter.ts) both send from it,
 * from different async paths (the tick loop and HTTP requests), so every executor send goes through this lock.
 */
export const executorLock = new Mutex();

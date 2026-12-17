/**
 * Deadlock-free ordered per-account lock manager mirroring ReentrantLock behavior
 * so concurrent transfers on the same account cannot corrupt balances.
 */
class AsyncMutex {
  private locked = false;
  private queue: Array<() => void> = [];

  async acquire(): Promise<() => void> {
    if (!this.locked) {
      this.locked = true;
      return () => this.release();
    }

    return new Promise<() => void>((resolve) => {
      this.queue.push(() => {
        this.locked = true;
        resolve(() => this.release());
      });
    });
  }

  private release(): void {
    const next = this.queue.shift();
    if (next) {
      next();
    } else {
      this.locked = false;
    }
  }
}

class AccountLockManager {
  private locks = new Map<string, AsyncMutex>();

  private getMutex(accountKey: string): AsyncMutex {
    let mutex = this.locks.get(accountKey);
    if (!mutex) {
      mutex = new AsyncMutex();
      this.locks.set(accountKey, mutex);
    }
    return mutex;
  }

  async withAccountLocks<T>(accountNumbers: string[], task: () => Promise<T> | T): Promise<T> {
    const uniqueSorted = Array.from(new Set(accountNumbers)).sort();
    const releases: Array<() => void> = [];
    try {
      for (const acc of uniqueSorted) {
        const release = await this.getMutex(acc).acquire();
        releases.push(release);
      }
      return await task();
    } finally {
      for (let i = releases.length - 1; i >= 0; i--) {
        releases[i]();
      }
    }
  }
}

export const accountLockManager = new AccountLockManager();

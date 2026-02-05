/**
 * Async mutex for protecting critical sections from concurrent access.
 */

/**
 * A simple async mutex that allows only one operation at a time.
 * Uses a queue to ensure fair ordering of waiting operations.
 */
export class AsyncMutex {
  private locked = false;
  private queue: Array<() => void> = [];

  /**
   * Acquire the mutex lock.
   * @returns A function to release the lock. Must be called when done.
   *
   * @example
   * ```typescript
   * const mutex = new AsyncMutex();
   *
   * async function criticalSection() {
   *   const release = await mutex.acquire();
   *   try {
   *     // Do protected work
   *   } finally {
   *     release();
   *   }
   * }
   * ```
   */
  async acquire(): Promise<() => void> {
    if (!this.locked) {
      this.locked = true;
      return () => this.release();
    }

    // Wait for our turn
    return new Promise((resolve) => {
      this.queue.push(() => {
        resolve(() => this.release());
      });
    });
  }

  private release(): void {
    const next = this.queue.shift();
    if (next) {
      // Pass the lock to the next waiter
      next();
    } else {
      this.locked = false;
    }
  }

  /**
   * Check if the mutex is currently locked.
   */
  isLocked(): boolean {
    return this.locked;
  }

  /**
   * Get the number of operations waiting for the lock.
   */
  getQueueLength(): number {
    return this.queue.length;
  }
}

/**
 * Execute a function while holding a mutex lock.
 * Ensures the lock is released even if the function throws.
 *
 * @param mutex The mutex to use
 * @param fn The function to execute
 * @returns The result of the function
 *
 * @example
 * ```typescript
 * const result = await withMutex(mutex, async () => {
 *   return await someProtectedOperation();
 * });
 * ```
 */
export async function withMutex<T>(mutex: AsyncMutex, fn: () => Promise<T>): Promise<T> {
  const release = await mutex.acquire();
  try {
    return await fn();
  } finally {
    release();
  }
}

/**
 * A keyed mutex that provides separate locks for different keys.
 * Useful for protecting per-resource operations (e.g., per-VM state).
 */
export class KeyedMutex {
  private mutexes = new Map<string, AsyncMutex>();

  /**
   * Acquire a lock for a specific key.
   * @param key The key to lock
   * @returns A function to release the lock
   */
  async acquire(key: string): Promise<() => void> {
    let mutex = this.mutexes.get(key);
    if (!mutex) {
      mutex = new AsyncMutex();
      this.mutexes.set(key, mutex);
    }
    return mutex.acquire();
  }

  /**
   * Check if a specific key is locked.
   */
  isLocked(key: string): boolean {
    const mutex = this.mutexes.get(key);
    return mutex ? mutex.isLocked() : false;
  }

  /**
   * Get all currently locked keys.
   */
  getLockedKeys(): string[] {
    return Array.from(this.mutexes.entries())
      .filter(([, mutex]) => mutex.isLocked())
      .map(([key]) => key);
  }

  /**
   * Clean up mutexes that are no longer needed.
   * Only removes mutexes that are not locked and have no waiters.
   */
  cleanup(): number {
    let removed = 0;
    for (const [key, mutex] of this.mutexes.entries()) {
      if (!mutex.isLocked() && mutex.getQueueLength() === 0) {
        this.mutexes.delete(key);
        removed++;
      }
    }
    return removed;
  }
}

/**
 * Execute a function while holding a keyed mutex lock.
 */
export async function withKeyedMutex<T>(
  mutex: KeyedMutex,
  key: string,
  fn: () => Promise<T>
): Promise<T> {
  const release = await mutex.acquire(key);
  try {
    return await fn();
  } finally {
    release();
  }
}

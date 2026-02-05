/**
 * Retry utility with exponential backoff for handling transient failures.
 */

export interface RetryOptions {
  /** Maximum number of retry attempts (default: 3) */
  maxAttempts: number;
  /** Initial delay in milliseconds before first retry (default: 1000) */
  delayMs: number;
  /** Multiplier for exponential backoff (default: 2) */
  backoffMultiplier: number;
  /** Error patterns that should trigger a retry */
  retryableErrors: string[];
  /** Optional callback for logging retry attempts */
  onRetry?: (attempt: number, error: Error, nextDelayMs: number) => void;
}

export const DEFAULT_RETRY_OPTIONS: RetryOptions = {
  maxAttempts: 3,
  delayMs: 1000,
  backoffMultiplier: 2,
  retryableErrors: [
    "ETIMEDOUT",
    "ECONNRESET",
    "ECONNREFUSED",
    "EHOSTUNREACH",
    "ENETUNREACH",
    "SSH",
    "connection refused",
    "Connection reset",
    "timed out",
    "timeout",
    "socket hang up",
  ],
};

/**
 * Check if an error is retryable based on its message or code.
 */
export function isRetryableError(error: unknown, retryableErrors: string[]): boolean {
  if (error instanceof Error) {
    const errorString = `${error.message} ${(error as NodeJS.ErrnoException).code || ""}`;
    return retryableErrors.some(
      (pattern) => errorString.toLowerCase().includes(pattern.toLowerCase())
    );
  }
  return false;
}

/**
 * Sleep for a specified number of milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute a function with automatic retry on transient failures.
 *
 * @param fn The async function to execute
 * @param options Retry configuration options
 * @returns The result of the function if successful
 * @throws The last error if all retries are exhausted
 *
 * @example
 * ```typescript
 * const result = await withRetry(
 *   () => fetchDataFromNetwork(),
 *   { maxAttempts: 3, delayMs: 1000, backoffMultiplier: 2, retryableErrors: ["ETIMEDOUT"] }
 * );
 * ```
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: Partial<RetryOptions> = {}
): Promise<T> {
  const opts: RetryOptions = { ...DEFAULT_RETRY_OPTIONS, ...options };
  let lastError: Error | undefined;
  let currentDelay = opts.delayMs;

  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      // Don't retry on the last attempt or if error is not retryable
      if (attempt === opts.maxAttempts || !isRetryableError(error, opts.retryableErrors)) {
        throw lastError;
      }

      // Notify about retry if callback provided
      if (opts.onRetry) {
        opts.onRetry(attempt, lastError, currentDelay);
      }

      // Wait before retrying
      await sleep(currentDelay);

      // Increase delay for next attempt
      currentDelay = Math.round(currentDelay * opts.backoffMultiplier);
    }
  }

  // This should never be reached, but TypeScript needs it
  throw lastError ?? new Error("Retry failed without error");
}

/**
 * Retry configuration presets for common use cases.
 */
export const RETRY_PRESETS: Record<string, RetryOptions> = {
  /** Network operations (SSH, HTTP) - 3 attempts with 1s/2s/4s delays */
  network: {
    maxAttempts: 3,
    delayMs: 1000,
    backoffMultiplier: 2,
    retryableErrors: [
      "ETIMEDOUT",
      "ECONNRESET",
      "ECONNREFUSED",
      "EHOSTUNREACH",
      "ENETUNREACH",
      "SSH",
      "connection refused",
      "Connection reset",
      "timed out",
      "timeout",
      "socket hang up",
    ],
  },
  /** Lima VM operations - more attempts for VM startup */
  lima: {
    maxAttempts: 5,
    delayMs: 2000,
    backoffMultiplier: 1.5,
    retryableErrors: [
      "ETIMEDOUT",
      "ECONNRESET",
      "SSH",
      "connection refused",
      "timed out",
      "timeout",
      "socket hang up",
      "instance is not running",
      "not running",
    ],
  },
  /** Quick retries for transient issues */
  quick: {
    maxAttempts: 2,
    delayMs: 500,
    backoffMultiplier: 2,
    retryableErrors: ["ETIMEDOUT", "ECONNRESET", "timed out"],
  },
};

/**
 * Lintian result caching to avoid redundant analysis.
 */

import type { LintianResult } from "./types.js";

export interface CacheEntry {
  result: LintianResult;
  timestamp: number;
  hash: string;
}

export interface LintCacheOptions {
  /** Time-to-live in milliseconds (default: 1 hour) */
  ttlMs: number;
  /** Maximum number of entries to cache (default: 100) */
  maxEntries: number;
}

const DEFAULT_OPTIONS: LintCacheOptions = {
  ttlMs: 60 * 60 * 1000, // 1 hour
  maxEntries: 100,
};

/**
 * In-memory cache for lintian results.
 * Uses file hash as key to detect when re-analysis is needed.
 */
export class LintCache {
  private cache = new Map<string, CacheEntry>();
  private options: LintCacheOptions;

  constructor(options: Partial<LintCacheOptions> = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Get a cached result if available and not expired.
   * @param hash SHA256 hash of the target file (.changes or .deb)
   */
  get(hash: string): LintianResult | undefined {
    const entry = this.cache.get(hash);
    if (!entry) return undefined;

    // Check if expired
    if (Date.now() - entry.timestamp > this.options.ttlMs) {
      this.cache.delete(hash);
      return undefined;
    }

    return entry.result;
  }

  /**
   * Store a result in the cache.
   * @param hash SHA256 hash of the target file
   * @param result Lintian result to cache
   */
  set(hash: string, result: LintianResult): void {
    // Evict oldest entries if at capacity
    if (this.cache.size >= this.options.maxEntries) {
      this.evictOldest();
    }

    this.cache.set(hash, {
      result,
      timestamp: Date.now(),
      hash,
    });
  }

  /**
   * Check if a hash is in the cache (regardless of expiration).
   */
  has(hash: string): boolean {
    return this.cache.has(hash);
  }

  /**
   * Remove a specific entry from the cache.
   */
  delete(hash: string): boolean {
    return this.cache.delete(hash);
  }

  /**
   * Clear all cached entries.
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Get the number of cached entries.
   */
  size(): number {
    return this.cache.size;
  }

  /**
   * Get cache statistics.
   */
  stats(): { size: number; oldestAge: number; newestAge: number } {
    if (this.cache.size === 0) {
      return { size: 0, oldestAge: 0, newestAge: 0 };
    }

    const now = Date.now();
    let oldest = now;
    let newest = 0;

    for (const entry of this.cache.values()) {
      if (entry.timestamp < oldest) oldest = entry.timestamp;
      if (entry.timestamp > newest) newest = entry.timestamp;
    }

    return {
      size: this.cache.size,
      oldestAge: now - oldest,
      newestAge: now - newest,
    };
  }

  /**
   * Remove expired entries.
   * @returns Number of entries removed
   */
  prune(): number {
    const now = Date.now();
    let removed = 0;

    for (const [hash, entry] of this.cache) {
      if (now - entry.timestamp > this.options.ttlMs) {
        this.cache.delete(hash);
        removed++;
      }
    }

    return removed;
  }

  /**
   * Evict the oldest entry to make room for new ones.
   */
  private evictOldest(): void {
    let oldestHash: string | undefined;
    let oldestTime = Infinity;

    for (const [hash, entry] of this.cache) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp;
        oldestHash = hash;
      }
    }

    if (oldestHash) {
      this.cache.delete(oldestHash);
    }
  }
}

// Global cache instance
let globalCache: LintCache | undefined;

/**
 * Get the global lint cache instance.
 */
export function getLintCache(): LintCache {
  if (!globalCache) {
    globalCache = new LintCache();
  }
  return globalCache;
}

/**
 * Reset the global cache (useful for testing).
 */
export function resetLintCache(): void {
  globalCache = undefined;
}

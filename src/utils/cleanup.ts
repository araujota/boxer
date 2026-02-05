/**
 * Cleanup utilities for managing temporary files and resources.
 */

import { readdir, stat, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BOXER_TEMP_PREFIX = "boxer-";
const DEFAULT_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface CleanupResult {
  removed: string[];
  failed: Array<{ path: string; error: string }>;
  skipped: string[];
}

/**
 * Clean up orphaned temporary files created by Boxer.
 *
 * @param maxAgeMs Maximum age of temp files to keep (default: 24 hours)
 * @returns Summary of cleanup operations
 */
export async function cleanupOrphanedTempFiles(
  maxAgeMs: number = DEFAULT_MAX_AGE_MS
): Promise<CleanupResult> {
  const result: CleanupResult = {
    removed: [],
    failed: [],
    skipped: [],
  };

  const tempDir = tmpdir();
  const cutoffTime = Date.now() - maxAgeMs;

  try {
    const entries = await readdir(tempDir);

    for (const entry of entries) {
      if (!entry.startsWith(BOXER_TEMP_PREFIX)) {
        continue;
      }

      const fullPath = join(tempDir, entry);

      try {
        const stats = await stat(fullPath);
        const modTime = stats.mtime.getTime();

        if (modTime < cutoffTime) {
          await rm(fullPath, { recursive: true, force: true });
          result.removed.push(fullPath);
        } else {
          result.skipped.push(fullPath);
        }
      } catch (error) {
        result.failed.push({
          path: fullPath,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  } catch (error) {
    // If we can't read the temp directory, return empty result
    result.failed.push({
      path: tempDir,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  return result;
}

/**
 * Remove a specific temporary file or directory.
 *
 * @param path Path to remove
 * @returns true if removed, false if not found or failed
 */
export async function cleanupTempPath(path: string): Promise<boolean> {
  try {
    await rm(path, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Create a cleanup handler that removes a path when called.
 * Useful for finally blocks.
 *
 * @param path Path to clean up
 * @returns Cleanup function
 *
 * @example
 * ```typescript
 * const tempFile = "/tmp/boxer-xyz/config.yaml";
 * const cleanup = createCleanupHandler(tempFile);
 * try {
 *   // Use temp file
 * } finally {
 *   await cleanup();
 * }
 * ```
 */
export function createCleanupHandler(path: string): () => Promise<void> {
  return async () => {
    await cleanupTempPath(path);
  };
}

/**
 * Clean up a list of paths, continuing even if some fail.
 *
 * @param paths Paths to clean up
 * @returns Number of successfully removed paths
 */
export async function cleanupPaths(paths: string[]): Promise<number> {
  let removed = 0;
  for (const path of paths) {
    if (await cleanupTempPath(path)) {
      removed++;
    }
  }
  return removed;
}

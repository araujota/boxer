/**
 * Persistent build log archive for tracking build history.
 * Stores logs in ~/.boxer/build-logs/ with auto-pruning.
 */

import { readFile, writeFile, readdir, mkdir, unlink, stat } from "fs/promises";
import { join } from "path";
import { homedir } from "os";
import type { SyncAction, SyncResult } from "../sync/types.js";
import type { BuildDiagnosis } from "../detect/build-diagnosis.js";

export interface BuildLogEntry {
  id: string;
  timestamp: Date;
  vmName: string;
  projectDir: string;
  action: SyncAction;
  success: boolean;
  durationMs: number;
  buildDurationMs: number;
  installDurationMs: number;
  postActionDurationMs: number;
  output?: string;
  error?: string;
  packageFile?: string;
  triggeredBy: string[];
  diagnosis?: BuildDiagnosis;
}

export interface BuildLogFilter {
  vmName?: string;
  projectDir?: string;
  success?: boolean;
  action?: SyncAction;
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
}

export interface BuildLogStats {
  totalBuilds: number;
  successfulBuilds: number;
  failedBuilds: number;
  avgDurationMs: number;
  mostCommonErrors: Array<{ message: string; count: number }>;
}

const BUILD_LOGS_DIR = join(homedir(), ".boxer", "build-logs");
const DEFAULT_RETENTION_DAYS = 30;
const MAX_OUTPUT_LENGTH = 50_000; // Limit stored output size

/**
 * Build log archive for persistent storage and querying.
 */
export class BuildLogArchive {
  private retentionDays: number;

  constructor(retentionDays: number = DEFAULT_RETENTION_DAYS) {
    this.retentionDays = retentionDays;
  }

  /**
   * Append a new build log entry.
   */
  async append(entry: Omit<BuildLogEntry, "id" | "timestamp">): Promise<BuildLogEntry> {
    await mkdir(BUILD_LOGS_DIR, { recursive: true });

    const now = new Date();
    const fullEntry: BuildLogEntry = {
      ...entry,
      id: generateId(),
      timestamp: now,
      // Truncate output if too long
      output: entry.output?.slice(0, MAX_OUTPUT_LENGTH),
    };

    const dateKey = formatDateKey(now);
    const filePath = join(BUILD_LOGS_DIR, `${dateKey}.jsonl`);

    // Append to daily file (JSON Lines format)
    const line = JSON.stringify(fullEntry) + "\n";
    await writeFile(filePath, line, { flag: "a" });

    return fullEntry;
  }

  /**
   * Create a build log entry from a SyncResult.
   */
  async appendFromSyncResult(
    vmName: string,
    projectDir: string,
    result: SyncResult
  ): Promise<BuildLogEntry> {
    return this.append({
      vmName,
      projectDir,
      action: result.action,
      success: result.success,
      durationMs: result.totalDurationMs,
      buildDurationMs: result.buildDurationMs,
      installDurationMs: result.installDurationMs,
      postActionDurationMs: result.postActionDurationMs,
      output: result.buildOutput,
      error: result.error,
      packageFile: result.packageFile,
      triggeredBy: result.triggeredBy,
      diagnosis: result.diagnosis,
    });
  }

  /**
   * Query build logs with filters.
   */
  async query(filter: BuildLogFilter = {}): Promise<BuildLogEntry[]> {
    const results: BuildLogEntry[] = [];

    try {
      const files = await readdir(BUILD_LOGS_DIR);
      const jsonlFiles = files.filter((f) => f.endsWith(".jsonl")).sort().reverse();

      // Filter by date range at file level
      const fromDate = filter.fromDate ?? new Date(0);
      const toDate = filter.toDate ?? new Date();

      for (const file of jsonlFiles) {
        const dateKey = file.replace(".jsonl", "");
        const fileDate = parseDateKey(dateKey);

        if (fileDate < fromDate || fileDate > toDate) continue;

        const filePath = join(BUILD_LOGS_DIR, file);
        const content = await readFile(filePath, "utf-8");
        const lines = content.trim().split("\n").filter(Boolean);

        for (const line of lines) {
          try {
            const entry = JSON.parse(line) as BuildLogEntry;
            entry.timestamp = new Date(entry.timestamp);

            if (matchesFilter(entry, filter)) {
              results.push(entry);
            }

            if (filter.limit && results.length >= filter.limit) {
              return results;
            }
          } catch {
            // Skip malformed entries
            continue;
          }
        }
      }
    } catch {
      // Directory doesn't exist or can't be read
    }

    return results;
  }

  /**
   * Get statistics about build history.
   */
  async getStats(filter: BuildLogFilter = {}): Promise<BuildLogStats> {
    const entries = await this.query(filter);

    const totalBuilds = entries.length;
    const successfulBuilds = entries.filter((e) => e.success).length;
    const failedBuilds = totalBuilds - successfulBuilds;

    const avgDurationMs =
      entries.length > 0
        ? entries.reduce((sum, e) => sum + e.durationMs, 0) / entries.length
        : 0;

    // Count error messages
    const errorCounts = new Map<string, number>();
    for (const entry of entries) {
      if (entry.error) {
        // Normalize error message
        const normalizedError = normalizeError(entry.error);
        errorCounts.set(normalizedError, (errorCounts.get(normalizedError) || 0) + 1);
      }
    }

    const mostCommonErrors = Array.from(errorCounts.entries())
      .map(([message, count]) => ({ message, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      totalBuilds,
      successfulBuilds,
      failedBuilds,
      avgDurationMs,
      mostCommonErrors,
    };
  }

  /**
   * Get the most recent build for a VM/project.
   */
  async getLatest(vmName: string, projectDir?: string): Promise<BuildLogEntry | undefined> {
    const results = await this.query({
      vmName,
      projectDir,
      limit: 1,
    });
    return results[0];
  }

  /**
   * Get recent failures for a VM/project.
   */
  async getRecentFailures(
    vmName?: string,
    limit: number = 10
  ): Promise<BuildLogEntry[]> {
    return this.query({
      vmName,
      success: false,
      limit,
    });
  }

  /**
   * Prune entries older than the retention period.
   * @returns Number of files deleted
   */
  async prune(): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - this.retentionDays);

    let deleted = 0;

    try {
      const files = await readdir(BUILD_LOGS_DIR);

      for (const file of files) {
        if (!file.endsWith(".jsonl")) continue;

        const dateKey = file.replace(".jsonl", "");
        const fileDate = parseDateKey(dateKey);

        if (fileDate < cutoffDate) {
          await unlink(join(BUILD_LOGS_DIR, file));
          deleted++;
        }
      }
    } catch {
      // Directory doesn't exist or can't be read
    }

    return deleted;
  }

  /**
   * Get total size of the build log archive.
   */
  async getArchiveSize(): Promise<{ totalBytes: number; fileCount: number }> {
    let totalBytes = 0;
    let fileCount = 0;

    try {
      const files = await readdir(BUILD_LOGS_DIR);

      for (const file of files) {
        if (!file.endsWith(".jsonl")) continue;

        const filePath = join(BUILD_LOGS_DIR, file);
        const stats = await stat(filePath);
        totalBytes += stats.size;
        fileCount++;
      }
    } catch {
      // Directory doesn't exist
    }

    return { totalBytes, fileCount };
  }
}

// Helper functions

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatDateKey(date: Date): string {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD
}

function parseDateKey(key: string): Date {
  return new Date(key);
}

function matchesFilter(entry: BuildLogEntry, filter: BuildLogFilter): boolean {
  if (filter.vmName && entry.vmName !== filter.vmName) return false;
  if (filter.projectDir && entry.projectDir !== filter.projectDir) return false;
  if (filter.success !== undefined && entry.success !== filter.success) return false;
  if (filter.action && entry.action !== filter.action) return false;
  if (filter.fromDate && entry.timestamp < filter.fromDate) return false;
  if (filter.toDate && entry.timestamp > filter.toDate) return false;
  return true;
}

function normalizeError(error: string): string {
  // Remove file paths and line numbers for grouping
  return error
    .replace(/\/[^\s:]+/g, "<path>")
    .replace(/:\d+/g, ":<line>")
    .slice(0, 100);
}

// Global archive instance
let globalArchive: BuildLogArchive | undefined;

/**
 * Get the global build log archive instance.
 */
export function getBuildLogArchive(): BuildLogArchive {
  if (!globalArchive) {
    globalArchive = new BuildLogArchive();
  }
  return globalArchive;
}

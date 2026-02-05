import { readFile, writeFile, readdir, mkdir, unlink } from "fs/promises";
import { join } from "path";
import { homedir } from "os";
import type { SyncResult, ProjectProfile } from "../sync/types.js";

export interface SessionData {
  vmName: string;
  savedAt: string;
  watchDir?: string;
  projectDir?: string;
  primaryService?: string;
  buildCommand?: string;
  debounceMs?: number;
  buildTimeoutMs?: number;
  logStreamerRunning: boolean;
  smartWatcherRunning: boolean;
  /** Queued file changes not yet processed */
  pendingChanges?: string[];
  /** Last sync result for continuity */
  lastSyncResult?: SyncResult;
  /** Cached project profile for faster recovery */
  projectProfile?: ProjectProfile;
}

function sessionDir(): string {
  return join(homedir(), ".boxer", "sessions");
}

function sessionPath(name: string): string {
  return join(sessionDir(), `${name}.json`);
}

export async function saveSession(data: SessionData): Promise<void> {
  const dir = sessionDir();
  await mkdir(dir, { recursive: true });
  await writeFile(
    sessionPath(data.vmName),
    JSON.stringify(data, null, 2),
    "utf-8"
  );
}

export async function loadSession(
  name: string
): Promise<SessionData | undefined> {
  try {
    const raw = await readFile(sessionPath(name), "utf-8");
    return JSON.parse(raw) as SessionData;
  } catch {
    return undefined;
  }
}

export async function deleteSession(name: string): Promise<void> {
  try {
    await unlink(sessionPath(name));
  } catch {
    // ignore if not found
  }
}

export async function listSessions(): Promise<string[]> {
  try {
    const files = await readdir(sessionDir());
    return files
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""));
  } catch {
    return [];
  }
}

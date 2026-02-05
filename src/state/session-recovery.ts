import { limaList } from "../lima/commands.js";
import { LogStreamer } from "../logs/log-streamer.js";
import { getVM, setVM } from "./vm-state.js";
import { listSessions, loadSession, deleteSession } from "./session-persistence.js";
import { createSmartWatcher } from "../sync/smart-watcher.js";
import { detectProject } from "../detect/project-detector.js";
import type { SmartWatcher, ProjectProfile } from "../sync/types.js";

export interface RecoveryResult {
  recovered: string[];
  failed: Array<{ name: string; reason: string }>;
  skipped: string[];
  smartWatchersRecovered: number;
}

export async function recoverSessions(): Promise<RecoveryResult> {
  const result: RecoveryResult = {
    recovered: [],
    failed: [],
    skipped: [],
    smartWatchersRecovered: 0,
  };

  const sessionNames = await listSessions();
  if (sessionNames.length === 0) return result;

  // Get running VMs
  let runningVMs: Set<string>;
  try {
    const instances = await limaList();
    runningVMs = new Set(
      instances.filter((i) => i.status === "Running").map((i) => i.name)
    );
  } catch {
    // Can't list VMs, skip recovery
    return result;
  }

  for (const name of sessionNames) {
    // Skip if already tracked in memory
    if (getVM(name)) {
      result.skipped.push(name);
      continue;
    }

    // Skip if VM isn't running
    if (!runningVMs.has(name)) {
      result.skipped.push(name);
      // Clean up stale session
      await deleteSession(name);
      continue;
    }

    try {
      const session = await loadSession(name);
      if (!session) {
        result.skipped.push(name);
        continue;
      }

      // Reconnect log streamer
      let logStreamer: LogStreamer | undefined;
      if (session.logStreamerRunning) {
        logStreamer = new LogStreamer(name);
        logStreamer.start();
      }

      // Recover smart watcher if it was running
      let smartWatcher: SmartWatcher | undefined;
      let projectProfile: ProjectProfile | undefined;

      if (session.smartWatcherRunning && session.projectDir) {
        try {
          // Use cached profile if available, otherwise re-detect
          if (session.projectProfile) {
            projectProfile = session.projectProfile;
          } else {
            projectProfile = await detectProject(session.projectDir);
          }

          smartWatcher = createSmartWatcher({
            vmName: name,
            projectDir: session.projectDir,
            profile: projectProfile,
            debounceMs: session.debounceMs,
            buildCommand: session.buildCommand,
            buildTimeoutMs: session.buildTimeoutMs,
          });

          result.smartWatchersRecovered++;
        } catch (watcherError) {
          // Log but don't fail the entire recovery
          console.error(
            `Failed to recover smart watcher for ${name}:`,
            watcherError instanceof Error ? watcherError.message : watcherError
          );
        }
      }

      setVM(name, {
        name,
        createdAt: new Date(session.savedAt),
        logStreamer,
        smartWatcher,
        projectProfile,
        watchDir: session.watchDir,
      });

      result.recovered.push(name);
    } catch (error) {
      result.failed.push({
        name,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return result;
}

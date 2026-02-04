import { limaList } from "../lima/commands.js";
import { LogStreamer } from "../logs/log-streamer.js";
import { getVM, setVM } from "./vm-state.js";
import { listSessions, loadSession, deleteSession } from "./session-persistence.js";

export interface RecoveryResult {
  recovered: string[];
  failed: Array<{ name: string; reason: string }>;
  skipped: string[];
}

export async function recoverSessions(): Promise<RecoveryResult> {
  const result: RecoveryResult = {
    recovered: [],
    failed: [],
    skipped: [],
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

      setVM(name, {
        name,
        createdAt: new Date(session.savedAt),
        logStreamer,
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

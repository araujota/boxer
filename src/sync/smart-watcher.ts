import { watch } from "chokidar";
import { classifyBatch } from "./change-classifier.js";
import { executeSyncAction } from "./sync-engine.js";
import { SyncAction, type SmartWatcher, type SmartWatcherOptions, type SyncResult } from "./types.js";

export function createSmartWatcher(options: SmartWatcherOptions): SmartWatcher {
  const {
    vmName,
    projectDir,
    profile,
    debounceMs = 1000,
    buildCommand,
    buildTimeoutMs,
    onSync,
  } = options;

  const pendingChanges = new Set<string>();
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let syncing = false;
  let running = true;
  let lastResult: SyncResult | undefined;
  let syncCount = 0;

  const watcher = watch("**/*", {
    cwd: projectDir,
    ignoreInitial: true,
    ignored: [
      "**/node_modules/**",
      "**/.git/**",
      "**/*.deb",
      "**/*.changes",
      "**/*.buildinfo",
      "**/obj-*/**",
      "**/debian/tmp/**",
      "**/debian/.debhelper/**",
      "**/debian/files",
      "**/*.substvars",
      "**/*.debhelper.log",
      "**/*.o",
      "**/*.a",
      "**/*.so",
      "**/*.so.*",
      "**/*.la",
      "**/*.lo",
      "**/__pycache__/**",
      "**/CMakeFiles/**",
      "**/CMakeCache.txt",
      "**/.cmake/**",
      "**/builddir/**",
    ],
    awaitWriteFinish: {
      stabilityThreshold: 300,
      pollInterval: 100,
    },
  });

  async function processBatch(): Promise<void> {
    if (pendingChanges.size === 0) return;

    const batch = Array.from(pendingChanges);
    pendingChanges.clear();
    syncing = true;

    try {
      const classification = classifyBatch(batch, profile);

      if (classification.resolvedAction === SyncAction.Skip) {
        return;
      }

      const result = await executeSyncAction(
        vmName,
        profile,
        classification.resolvedAction,
        batch,
        { buildCommand, buildTimeoutMs }
      );

      lastResult = result;
      syncCount++;
      onSync?.(result);
    } finally {
      syncing = false;

      // If more changes accumulated during build, process them
      if (pendingChanges.size > 0) {
        void processBatch();
      }
    }
  }

  function scheduleProcess(): void {
    if (!running) return;

    if (syncing) {
      // Changes will be picked up after current build
      return;
    }

    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer);
    }

    debounceTimer = setTimeout(() => {
      debounceTimer = undefined;
      void processBatch();
    }, debounceMs);
  }

  function handleChange(relativePath: string): void {
    pendingChanges.add(relativePath);
    scheduleProcess();
  }

  watcher.on("add", handleChange);
  watcher.on("change", handleChange);
  watcher.on("unlink", handleChange);

  return {
    watcher,
    profile,
    async stop() {
      running = false;
      if (debounceTimer !== undefined) {
        clearTimeout(debounceTimer);
      }
      await watcher.close();
    },
    isRunning() {
      return running;
    },
    getLastResult() {
      return lastResult;
    },
    getSyncCount() {
      return syncCount;
    },
  };
}

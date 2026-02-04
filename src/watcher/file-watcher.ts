import { watch, type FSWatcher } from "chokidar";
import { basename } from "path";
import { limaCopy, limaShell } from "../lima/commands.js";

export interface WatcherOptions {
  vmName: string;
  watchDir: string;
  restartService?: string;
  debounceMs?: number;
  onInstall?: (file: string, success: boolean, error?: string) => void;
}

export function createFileWatcher(options: WatcherOptions): FSWatcher {
  const { vmName, watchDir, restartService, debounceMs = 2000, onInstall } = options;
  const pending = new Map<string, NodeJS.Timeout>();

  const watcher = watch("*.deb", {
    cwd: watchDir,
    ignoreInitial: true,
    awaitWriteFinish: {
      stabilityThreshold: debounceMs,
      pollInterval: 200,
    },
  });

  watcher.on("add", (relativePath) => {
    const fullPath = `${watchDir}/${relativePath}`;
    const filename = basename(relativePath);

    // Debounce per-file
    const existing = pending.get(filename);
    if (existing) clearTimeout(existing);

    pending.set(
      filename,
      setTimeout(async () => {
        pending.delete(filename);
        try {
          const guestPath = `/tmp/${filename}`;
          await limaCopy(vmName, fullPath, guestPath);
          const installResult = await limaShell(
            vmName,
            `sudo dpkg -i ${guestPath} && sudo apt-get install -f -y -qq`
          );
          const success = installResult.exitCode === 0;
          if (success && restartService) {
            await limaShell(vmName, `sudo systemctl restart ${restartService}`);
          }
          onInstall?.(filename, success, success ? undefined : installResult.stderr);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          onInstall?.(filename, false, message);
        }
      }, 100)
    );
  });

  watcher.on("change", (relativePath) => {
    // Treat changed .deb the same as a new one
    watcher.emit("add", relativePath);
  });

  return watcher;
}

export async function stopWatcher(watcher: FSWatcher): Promise<void> {
  await watcher.close();
}

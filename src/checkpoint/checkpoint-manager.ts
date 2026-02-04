import { readFile, writeFile, readdir, mkdir, unlink } from "fs/promises";
import { join } from "path";
import { homedir } from "os";
import { randomUUID } from "crypto";
import { limaShell } from "../lima/commands.js";
import { BoxerError } from "../utils/errors.js";
import type { CheckpointMetadata, CheckpointRestoreResult } from "./types.js";

function checkpointDir(vmName: string): string {
  return join(homedir(), ".boxer", "checkpoints", vmName);
}

function checkpointPath(vmName: string, id: string): string {
  return join(checkpointDir(vmName), `${id}.json`);
}

export async function createCheckpoint(
  vmName: string,
  label: string,
  notes?: string
): Promise<CheckpointMetadata> {
  // Capture package selections
  const selectionsResult = await limaShell(vmName, "dpkg --get-selections");
  if (selectionsResult.exitCode !== 0) {
    throw new BoxerError(
      "Failed to capture package selections",
      "CHECKPOINT_FAILED",
      selectionsResult.stderr
    );
  }

  const packageSelections = selectionsResult.stdout;
  const installedPackageCount = packageSelections
    .split("\n")
    .filter((l) => l.includes("install")).length;

  // Capture apt sources
  const sourcesResult = await limaShell(
    vmName,
    "cat /etc/apt/sources.list 2>/dev/null || echo ''"
  );
  const sourcesDResult = await limaShell(
    vmName,
    "ls /etc/apt/sources.list.d/ 2>/dev/null || echo ''"
  );

  // List .deb files in /tmp
  const debResult = await limaShell(
    vmName,
    "ls /tmp/*.deb 2>/dev/null || echo ''"
  );
  const debFiles = debResult.stdout
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const id = randomUUID().slice(0, 8);
  const metadata: CheckpointMetadata = {
    id,
    vmName,
    createdAt: new Date().toISOString(),
    label,
    packageSelections,
    installedPackageCount,
    debFilesPresent: debFiles,
    aptSourcesList: sourcesResult.stdout,
    aptSourcesD: sourcesDResult.stdout
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean),
    customNotes: notes,
  };

  const dir = checkpointDir(vmName);
  await mkdir(dir, { recursive: true });
  await writeFile(
    checkpointPath(vmName, id),
    JSON.stringify(metadata, null, 2),
    "utf-8"
  );

  return metadata;
}

export async function restoreCheckpoint(
  vmName: string,
  checkpointId: string
): Promise<CheckpointRestoreResult> {
  const metadata = await loadCheckpoint(vmName, checkpointId);
  if (!metadata) {
    throw new BoxerError(
      `Checkpoint "${checkpointId}" not found`,
      "CHECKPOINT_NOT_FOUND"
    );
  }

  // Get current state for diff
  const currentResult = await limaShell(vmName, "dpkg --get-selections");
  const currentCount = currentResult.stdout
    .split("\n")
    .filter((l) => l.includes("install")).length;

  // Write selections and apply
  const writeResult = await limaShell(
    vmName,
    `echo '${metadata.packageSelections.replace(/'/g, "'\\''")}' | sudo dpkg --set-selections`
  );

  if (writeResult.exitCode !== 0) {
    return {
      success: false,
      packagesAdded: 0,
      packagesRemoved: 0,
      errors: [writeResult.stderr],
      output: writeResult.stdout,
    };
  }

  const applyResult = await limaShell(
    vmName,
    "sudo apt-get dselect-upgrade -y",
    600_000
  );

  const errors: string[] = [];
  if (applyResult.exitCode !== 0) {
    errors.push(applyResult.stderr);
  }

  return {
    success: applyResult.exitCode === 0,
    packagesAdded: Math.max(0, metadata.installedPackageCount - currentCount),
    packagesRemoved: Math.max(0, currentCount - metadata.installedPackageCount),
    errors,
    output: [applyResult.stdout, applyResult.stderr].filter(Boolean).join("\n"),
  };
}

export async function listCheckpoints(
  vmName: string
): Promise<CheckpointMetadata[]> {
  const dir = checkpointDir(vmName);
  try {
    const files = await readdir(dir);
    const checkpoints: CheckpointMetadata[] = [];
    for (const file of files) {
      if (!file.endsWith(".json")) continue;
      try {
        const data = await readFile(join(dir, file), "utf-8");
        checkpoints.push(JSON.parse(data) as CheckpointMetadata);
      } catch {
        // skip corrupt checkpoint files
      }
    }
    return checkpoints.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch {
    return [];
  }
}

export async function deleteCheckpoint(
  vmName: string,
  checkpointId: string
): Promise<void> {
  const path = checkpointPath(vmName, checkpointId);
  try {
    await unlink(path);
  } catch {
    throw new BoxerError(
      `Checkpoint "${checkpointId}" not found`,
      "CHECKPOINT_NOT_FOUND"
    );
  }
}

async function loadCheckpoint(
  vmName: string,
  id: string
): Promise<CheckpointMetadata | undefined> {
  try {
    const data = await readFile(checkpointPath(vmName, id), "utf-8");
    return JSON.parse(data) as CheckpointMetadata;
  } catch {
    return undefined;
  }
}

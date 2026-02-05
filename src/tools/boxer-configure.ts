import { z } from "zod";
import { writeFile, mkdtemp } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { limaDelete, limaCreate, limaStart, limaList, limaShell } from "../lima/commands.js";
import { generateLimaYaml } from "../lima/config.js";
import { getVM, setVM } from "../state/vm-state.js";
import { killTmuxSession, createTmuxSession } from "../tmux/session.js";
import { stopWatcher } from "../watcher/file-watcher.js";
import { LogStreamer } from "../logs/log-streamer.js";
import { formatToolError } from "../utils/errors.js";
import { BoxerError } from "../utils/errors.js";
import { cleanupTempPath } from "../utils/cleanup.js";
import {
  packageSpecSchema,
  loadConfig,
  saveConfig,
  diffConfig,
  mergeConfig,
  formatPkgSpec,
  type VMConfigUpdate,
  type ConfigDiff,
  type PackageChange,
} from "../config/vm-config.js";

const vmConfigUpdateSchema = z.object({
  distro: z.string().optional(),
  version: z.string().optional(),
  customImageUrl: z.string().optional(),
  cpus: z.number().min(1).max(16).optional(),
  memory: z.string().optional(),
  disk: z.string().optional(),
  packages: z.array(packageSpecSchema).optional(),
  provisionScripts: z.array(z.string()).optional(),
});

export const boxerConfigureSchema = z.object({
  name: z.string().min(1).describe("Name of the VM to configure"),
  update: vmConfigUpdateSchema.describe("Configuration fields to update"),
  dryRun: z.boolean().default(false).describe("If true, show what would change without applying"),
});

type BoxerConfigureInput = z.infer<typeof boxerConfigureSchema>;

function formatDiff(diff: ConfigDiff): string {
  const lines: string[] = [];

  for (const change of diff.changes) {
    if (change.field === "packages") continue; // handled separately
    const tag = change.type === "cold" ? "[COLD - rebuild required]" : "[HOT]";
    lines.push(`${tag} ${change.field}: ${JSON.stringify(change.from)} -> ${JSON.stringify(change.to)}`);
  }

  for (const pc of diff.packageChanges) {
    if (pc.action === "install") {
      lines.push(`[HOT] + install ${formatPkgSpec(pc.name, pc.toVersion)}`);
    } else if (pc.action === "upgrade") {
      lines.push(`[HOT] ~ upgrade ${pc.name}: ${pc.fromVersion ?? "any"} -> ${pc.toVersion ?? "any"}`);
    } else {
      lines.push(`[HOT] - remove ${pc.name}`);
    }
  }

  return lines.join("\n");
}

async function applyHotChanges(name: string, packageChanges: PackageChange[]): Promise<string> {
  const instances = await limaList(name);
  const instance = instances.find((i) => i.name === name);
  if (!instance || instance.status !== "Running") {
    throw new BoxerError(
      `VM "${name}" is not running — hot changes require a running VM`,
      "VM_NOT_RUNNING"
    );
  }

  const output: string[] = [];

  // apt-get update first
  const updateResult = await limaShell(name, "sudo apt-get update -qq");
  if (updateResult.exitCode !== 0) {
    throw new BoxerError("apt-get update failed", "APT_UPDATE_FAILED", updateResult.stderr);
  }

  const toInstall = packageChanges
    .filter((c) => c.action === "install" || c.action === "upgrade")
    .map((c) => formatPkgSpec(c.name, c.toVersion));

  const toRemove = packageChanges
    .filter((c) => c.action === "remove")
    .map((c) => c.name);

  if (toInstall.length > 0) {
    const cmd = `sudo apt-get install -y -qq ${toInstall.join(" ")}`;
    const result = await limaShell(name, cmd);
    if (result.exitCode !== 0) {
      throw new BoxerError("apt-get install failed", "APT_INSTALL_FAILED", result.stderr);
    }
    output.push(`Installed: ${toInstall.join(", ")}`);
  }

  if (toRemove.length > 0) {
    const cmd = `sudo apt-get remove -y -qq ${toRemove.join(" ")}`;
    const result = await limaShell(name, cmd);
    if (result.exitCode !== 0) {
      throw new BoxerError("apt-get remove failed", "APT_REMOVE_FAILED", result.stderr);
    }
    output.push(`Removed: ${toRemove.join(", ")}`);
  }

  return output.join("\n");
}

async function applyColdChanges(name: string, update: VMConfigUpdate, mergedDistro: string, mergedVersion: string, mergedCpus: number, mergedMemory: string, mergedDisk: string, mergedPackages: { name: string; version?: string }[], mergedCustomImageUrl?: string, mergedProvisionScripts?: string[]): Promise<string> {
  // Stop all resources
  const vm = getVM(name);
  if (vm?.watcher) {
    await stopWatcher(vm.watcher);
  }
  if (vm?.logStreamer) {
    vm.logStreamer.stop();
  }
  await killTmuxSession(name);

  // Delete and recreate
  await limaDelete(name, true);

  const yaml = generateLimaYaml({
    name,
    distro: mergedDistro,
    version: mergedVersion,
    cpus: mergedCpus,
    memory: mergedMemory,
    disk: mergedDisk,
    packages: mergedPackages,
    customImageUrl: mergedCustomImageUrl,
    provisionScripts: mergedProvisionScripts,
  });

  let tmpDir: string | undefined;
  try {
    tmpDir = await mkdtemp(join(tmpdir(), "boxer-"));
    const yamlPath = join(tmpDir, `${name}.yaml`);
    await writeFile(yamlPath, yaml, "utf-8");

    await limaCreate(name, yamlPath);
    await limaStart(name);
  } finally {
    // Clean up temp directory
    if (tmpDir) {
      await cleanupTempPath(tmpDir);
    }
  }

  // Recreate tmux and log streamer
  await createTmuxSession(name);
  const logStreamer = new LogStreamer(name);
  logStreamer.start();

  setVM(name, {
    name,
    createdAt: vm?.createdAt ?? new Date(),
    logStreamer,
  });

  return "VM rebuilt and started with new configuration.";
}

export async function boxerConfigure(input: BoxerConfigureInput) {
  try {
    const current = await loadConfig(input.name);
    if (!current) {
      throw new BoxerError(
        `No persisted config found for VM "${input.name}"`,
        "CONFIG_NOT_FOUND",
        "The VM may have been created before config persistence was added. Recreate it with boxer_create."
      );
    }

    const update: VMConfigUpdate = input.update;
    const diff = diffConfig(current, update);

    if (diff.changes.length === 0) {
      return {
        content: [
          {
            type: "text" as const,
            text: `VM "${input.name}" is already at the desired state. No changes needed.`,
          },
        ],
      };
    }

    if (input.dryRun) {
      return {
        content: [
          {
            type: "text" as const,
            text: `## Dry run for "${input.name}"\n\n${formatDiff(diff)}\n\n${diff.hasColdChanges ? "Cold changes detected — VM will be destroyed and recreated." : "Only hot changes — packages will be updated live."}`,
          },
        ],
      };
    }

    const merged = mergeConfig(current, update);
    let resultText: string;

    if (diff.hasColdChanges) {
      resultText = await applyColdChanges(
        input.name,
        update,
        merged.distro,
        merged.version,
        merged.cpus,
        merged.memory,
        merged.disk,
        merged.packages,
        merged.customImageUrl,
        merged.provisionScripts,
      );
    } else {
      resultText = await applyHotChanges(input.name, diff.packageChanges);
    }

    await saveConfig(merged);

    // Update in-memory state with new config
    const vm = getVM(input.name);
    if (vm) {
      setVM(input.name, { ...vm, config: merged });
    }

    return {
      content: [
        {
          type: "text" as const,
          text: `## Configuration updated for "${input.name}"\n\n${formatDiff(diff)}\n\n${resultText}`,
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

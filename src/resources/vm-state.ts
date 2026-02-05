import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { limaList, limaShell } from "../lima/commands.js";
import { loadConfig } from "../config/vm-config.js";
import { getVM } from "../state/vm-state.js";

export function registerVmStateResource(server: McpServer): void {
  server.resource(
    "vm-state",
    new ResourceTemplate("boxer:///{vmName}/state", { list: listVmResourcesCb }),
    async (uri, params) => {
      const vmName = params.vmName as string;

      const lines: string[] = [`# VM State: ${vmName}`, ""];

      // Lima instance status
      try {
        const instances = await limaList(vmName);
        if (instances.length > 0) {
          const inst = instances[0];
          lines.push("## Lima Instance");
          lines.push(`- Status: ${inst.status}`);
          lines.push(`- Arch: ${inst.arch}`);
          lines.push(`- CPUs: ${inst.cpus}`);
          lines.push(`- Memory: ${(inst.memory / 1024 / 1024 / 1024).toFixed(1)} GiB`);
          lines.push(`- Disk: ${(inst.disk / 1024 / 1024 / 1024).toFixed(1)} GiB`);
          lines.push("");
        }
      } catch {
        lines.push("## Lima Instance");
        lines.push("- Status: unknown (query failed)");
        lines.push("");
      }

      // VMConfig from disk
      const config = await loadConfig(vmName);
      if (config) {
        lines.push("## Configuration");
        lines.push(`- Distro: ${config.distro} ${config.version}`);
        lines.push(`- Created: ${config.createdAt}`);
        lines.push(`- Updated: ${config.updatedAt}`);
        if (config.packages.length > 0) {
          lines.push(`- Packages: ${config.packages.map((p) => p.name).join(", ")}`);
        }
        lines.push("");
      }

      // Runtime state
      const vm = getVM(vmName);
      if (vm) {
        lines.push("## Runtime State");
        lines.push(`- Log streamer: ${vm.logStreamer?.isRunning() ? "running" : "stopped"}`);
        lines.push(`- Smart watcher: ${vm.smartWatcher?.isRunning() ? "running" : "stopped"}`);
        if (vm.smartWatcher) {
          lines.push(`- Sync count: ${vm.smartWatcher.getSyncCount()}`);
          const lastResult = vm.smartWatcher.getLastResult();
          if (lastResult) {
            lines.push(`- Last sync: ${lastResult.success ? "success" : "failed"} (${lastResult.totalDurationMs}ms)`);
          }
        }
        if (vm.projectProfile) {
          lines.push("");
          lines.push("## Project Profile");
          lines.push(`- Type: ${vm.projectProfile.projectType}`);
          if (vm.projectProfile.projectType === "debian") {
            lines.push(`- Package: ${vm.projectProfile.debian.packageName}`);
            lines.push(`- Binary packages: ${vm.projectProfile.debian.binaryPackages.join(", ")}`);
          } else {
            lines.push(`- Package: ${vm.projectProfile.rpm.packageName}`);
            lines.push(`- Version: ${vm.projectProfile.rpm.version}-${vm.projectProfile.rpm.release}`);
          }
          lines.push(`- Build command: ${vm.projectProfile.buildCommand}`);
          lines.push(`- Primary service: ${vm.projectProfile.primaryService ?? "none"}`);
        }
        lines.push("");
      }

      // Live VM data (with timeout)
      try {
        const [pkgResult, dfResult] = await Promise.all([
          limaShell(vmName, "dpkg -l 2>/dev/null | tail -20", 10_000),
          limaShell(vmName, "df -h /", 10_000),
        ]);

        if (pkgResult.exitCode === 0) {
          lines.push("## Recent Packages (last 20)");
          lines.push("```");
          lines.push(pkgResult.stdout.trim());
          lines.push("```");
          lines.push("");
        }

        if (dfResult.exitCode === 0) {
          lines.push("## Disk Usage");
          lines.push("```");
          lines.push(dfResult.stdout.trim());
          lines.push("```");
        }
      } catch {
        lines.push("## Live Data");
        lines.push("- Unable to query VM (may not be running)");
      }

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/markdown",
            text: lines.join("\n"),
          },
        ],
      };
    }
  );
}

async function listVmResourcesCb() {
  try {
    const instances = await limaList();
    return {
      resources: instances.map((inst) => ({
        uri: `boxer:///${inst.name}/state`,
        name: `${inst.name} state`,
        description: `Live state for VM ${inst.name} (${inst.status})`,
        mimeType: "text/markdown",
      })),
    };
  } catch {
    return { resources: [] };
  }
}

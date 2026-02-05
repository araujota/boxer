import { z } from "zod";
import { limaList } from "../lima/commands.js";
import { getVM, getAllVMs } from "../state/vm-state.js";
import { hasTmuxSession, getTmuxSessionName } from "../tmux/session.js";
import { formatToolError } from "../utils/errors.js";
import { loadConfig, formatPkgSpec } from "../config/vm-config.js";

export const boxerStatusSchema = z.object({
  name: z.string().optional().describe("Name of a specific VM to query (omit for all)"),
});

type BoxerStatusInput = z.infer<typeof boxerStatusSchema>;

export async function boxerStatus(input: BoxerStatusInput) {
  try {
    const instances = await limaList(input.name);

    if (instances.length === 0 && input.name) {
      return {
        content: [
          {
            type: "text" as const,
            text: `No VM found with name "${input.name}".`,
          },
        ],
      };
    }

    const statusEntries = await Promise.all(
      instances.map(async (instance) => {
        const vm = getVM(instance.name);
        const tmuxActive = await hasTmuxSession(instance.name);
        const config = await loadConfig(instance.name);

        let configInfo: string;
        if (config) {
          const pkgList = config.packages.length > 0
            ? config.packages.map((p) => formatPkgSpec(p.name, p.version)).join(", ")
            : "none";
          configInfo = [
            `- Distro: ${config.distro} ${config.version}`,
            config.customImageUrl ? `- Custom image: ${config.customImageUrl}` : null,
            `- Packages: ${pkgList}`,
            `- Config updated: ${config.updatedAt}`,
          ].filter(Boolean).join("\n");
        } else {
          configInfo = "- Config: not persisted (legacy VM)";
        }

        return {
          name: instance.name,
          status: instance.status,
          arch: instance.arch,
          cpus: instance.cpus,
          memory: instance.memory,
          disk: instance.disk,
          tmuxSession: tmuxActive ? getTmuxSessionName(instance.name) : null,
          logStreamer: vm?.logStreamer?.isRunning() ?? false,
          watchDir: vm?.watchDir ?? null,
          smartSync: vm?.smartWatcher?.isRunning()
            ? `running (package: ${vm.projectProfile?.projectType === "debian" ? vm.projectProfile.debian.packageName : vm.projectProfile?.rpm?.packageName ?? "unknown"}, syncs: ${vm.smartWatcher.getSyncCount()})`
            : "none",
          createdAt: vm?.createdAt?.toISOString() ?? null,
          configInfo,
        };
      })
    );

    // Include tracked VMs not in Lima list
    if (!input.name) {
      const limaNames = new Set(instances.map((i) => i.name));
      for (const vm of getAllVMs()) {
        if (!limaNames.has(vm.name)) {
          statusEntries.push({
            name: vm.name,
            status: "unknown (tracked but not in lima)",
            arch: "unknown",
            cpus: 0,
            memory: 0,
            disk: 0,
            tmuxSession: null,
            logStreamer: vm.logStreamer?.isRunning() ?? false,
            watchDir: vm.watchDir ?? null,
            smartSync: vm.smartWatcher?.isRunning()
              ? `running (package: ${vm.projectProfile?.projectType === "debian" ? vm.projectProfile.debian.packageName : vm.projectProfile?.rpm?.packageName ?? "unknown"}, syncs: ${vm.smartWatcher.getSyncCount()})`
              : "none",
            createdAt: vm.createdAt?.toISOString() ?? null,
            configInfo: vm.config
              ? `- Distro: ${vm.config.distro} ${vm.config.version}`
              : "- Config: not persisted (legacy VM)",
          });
        }
      }
    }

    const formatted = statusEntries
      .map(
        (s) =>
          `## ${s.name}\n- Status: ${s.status}\n- Arch: ${s.arch}\n- CPUs: ${s.cpus}\n- Memory: ${s.memory}\n- Disk: ${s.disk}\n- Tmux: ${s.tmuxSession ?? "none"}\n- Log streamer: ${s.logStreamer ? "running" : "stopped"}\n- Watch dir: ${s.watchDir ?? "none"}\n- Smart sync: ${s.smartSync}\n${s.configInfo}`
      )
      .join("\n\n");

    return {
      content: [
        {
          type: "text" as const,
          text: formatted || "No VMs found.",
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

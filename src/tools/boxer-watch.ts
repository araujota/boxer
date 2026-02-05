import { z } from "zod";
import { createFileWatcher } from "../watcher/file-watcher.js";
import { getVM, setVM } from "../state/vm-state.js";
import { stopWatcher } from "../watcher/file-watcher.js";
import { formatToolError, BoxerError } from "../utils/errors.js";
import { detectProject } from "../detect/project-detector.js";
import { createSmartWatcher } from "../sync/smart-watcher.js";
import { installBuildDeps } from "../sync/sync-engine.js";
import { saveSession } from "../state/session-persistence.js";

export const boxerWatchSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  watchDir: z.string().optional().describe("Host directory to watch for .deb files (legacy mode)"),
  projectDir: z.string().optional().describe("Project directory for smart sync mode (auto-detects project type, builds in VM)"),
  restartService: z.string().optional().describe("Systemd service to restart after package install"),
  debounceMs: z.number().min(500).default(2000).describe("Debounce interval in milliseconds"),
  buildCommand: z.string().optional().describe("Override build command (smart mode only)"),
  buildTimeoutMs: z.number().optional().describe("Build timeout in milliseconds (smart mode only)"),
  installBuildDeps: z.boolean().default(true).describe("Install build dependencies when starting smart watch (smart mode only)"),
});

const boxerWatchRefinedSchema = boxerWatchSchema.refine(
  (data) => (data.watchDir ? !data.projectDir : !!data.projectDir),
  { message: "Exactly one of watchDir or projectDir must be provided" }
);

type BoxerWatchInput = z.infer<typeof boxerWatchRefinedSchema>;

export async function boxerWatch(input: BoxerWatchInput) {
  try {
    const vm = getVM(input.name);

    // Stop existing watchers
    if (vm?.watcher) {
      await stopWatcher(vm.watcher);
    }
    if (vm?.smartWatcher) {
      await vm.smartWatcher.stop();
    }

    if (input.projectDir) {
      // Smart mode
      const profile = await detectProject(input.projectDir);

      // Override primary service if specified
      if (input.restartService) {
        profile.primaryService = input.restartService;
      }

      // Override build command if specified
      if (input.buildCommand) {
        profile.buildCommand = input.buildCommand;
      }

      // Install build deps
      if (input.installBuildDeps) {
        const depResult = await installBuildDeps(input.name, profile);
        if (!depResult.success) {
          throw new BoxerError(
            "Failed to install build dependencies",
            "BUILD_DEPS_FAILED",
            depResult.output
          );
        }
      }

      const smartWatcher = createSmartWatcher({
        vmName: input.name,
        projectDir: input.projectDir,
        profile,
        debounceMs: input.debounceMs,
        buildCommand: input.buildCommand,
        buildTimeoutMs: input.buildTimeoutMs,
      });

      setVM(input.name, {
        name: input.name,
        createdAt: vm?.createdAt ?? new Date(),
        logStreamer: vm?.logStreamer,
        watcher: vm?.watcher,
        watchDir: vm?.watchDir,
        smartWatcher,
        projectProfile: profile,
      });

      await saveSession({
        vmName: input.name,
        savedAt: new Date().toISOString(),
        projectDir: input.projectDir,
        primaryService: profile.primaryService,
        buildCommand: profile.buildCommand,
        debounceMs: input.debounceMs,
        buildTimeoutMs: input.buildTimeoutMs,
        logStreamerRunning: !!vm?.logStreamer?.isRunning(),
        smartWatcherRunning: true,
      });

      const packageName = profile.projectType === "debian"
        ? profile.debian.packageName
        : profile.rpm.packageName;
      const lines = [
        `Smart sync active for "${input.projectDir}" on VM "${input.name}".`,
        ``,
        `Project type: ${profile.projectType}`,
        `Package: ${packageName}`,
        `Build command: ${profile.buildCommand}`,
        `Primary service: ${profile.primaryService ?? "none"}`,
        `Detected services: ${profile.services.map((s) => s.serviceName).join(", ") || "none"}`,
        ``,
        `File changes will be automatically built, installed, and the appropriate post-action taken.`,
      ];

      return {
        content: [
          {
            type: "text" as const,
            text: lines.join("\n"),
          },
        ],
      };
    }

    // Legacy mode
    if (!input.watchDir) {
      throw new BoxerError("watchDir is required for legacy mode", "INVALID_INPUT");
    }

    const watcher = createFileWatcher({
      vmName: input.name,
      watchDir: input.watchDir,
      restartService: input.restartService,
      debounceMs: input.debounceMs,
    });

    setVM(input.name, {
      name: input.name,
      createdAt: vm?.createdAt ?? new Date(),
      logStreamer: vm?.logStreamer,
      watcher,
      watchDir: input.watchDir,
    });

    return {
      content: [
        {
          type: "text" as const,
          text: `Watching "${input.watchDir}" for .deb files.\n\nNew or changed .deb files will be automatically installed on VM "${input.name}".${input.restartService ? `\nService "${input.restartService}" will be restarted after each install.` : ""}`,
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

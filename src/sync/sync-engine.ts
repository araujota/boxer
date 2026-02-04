import { limaShell } from "../lima/commands.js";
import { SyncAction, type ProjectProfile, type SyncResult } from "./types.js";
import { diagnoseBuildFailure } from "../detect/build-diagnosis.js";

export async function installBuildDeps(
  vmName: string,
  profile: ProjectProfile
): Promise<{ success: boolean; output: string }> {
  try {
    const updateResult = await limaShell(vmName, "sudo apt-get update -qq");
    if (updateResult.exitCode !== 0) {
      return { success: false, output: `apt-get update failed: ${updateResult.stderr}` };
    }

    const packages = ["dpkg-dev", "fakeroot", ...profile.debian.buildDepends];
    const installResult = await limaShell(
      vmName,
      `sudo apt-get install -y -qq ${packages.join(" ")}`,
      300_000
    );

    return {
      success: installResult.exitCode === 0,
      output: installResult.exitCode === 0
        ? installResult.stdout
        : installResult.stderr,
    };
  } catch (error) {
    return {
      success: false,
      output: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function executeSyncAction(
  vmName: string,
  profile: ProjectProfile,
  action: SyncAction,
  triggeredBy: string[],
  options?: { buildCommand?: string; buildTimeoutMs?: number }
): Promise<SyncResult> {
  const totalStart = Date.now();

  if (action === SyncAction.Skip) {
    return {
      success: true,
      action,
      buildDurationMs: 0,
      installDurationMs: 0,
      postActionDurationMs: 0,
      totalDurationMs: 0,
      triggeredBy,
    };
  }

  const buildCommand = options?.buildCommand ?? profile.buildCommand;
  const buildTimeout = options?.buildTimeoutMs ?? 300_000;
  let buildOutput = "";
  let debFile: string | undefined;

  // Build
  const buildStart = Date.now();
  try {
    const buildResult = await limaShell(
      vmName,
      `cd '${profile.projectDir}' && ${buildCommand}`,
      buildTimeout
    );
    buildOutput = buildResult.stdout + buildResult.stderr;
    if (buildResult.exitCode !== 0) {
      const diagnosis = diagnoseBuildFailure(buildOutput);
      return {
        success: false,
        action,
        buildDurationMs: Date.now() - buildStart,
        installDurationMs: 0,
        postActionDurationMs: 0,
        totalDurationMs: Date.now() - totalStart,
        buildOutput,
        error: `Build failed: ${diagnosis.summary}${diagnosis.suggestedFix ? `\nSuggested fix: ${diagnosis.suggestedFix}` : ""}`,
        diagnosis,
        triggeredBy,
      };
    }
  } catch (error) {
    return {
      success: false,
      action,
      buildDurationMs: Date.now() - buildStart,
      installDurationMs: 0,
      postActionDurationMs: 0,
      totalDurationMs: Date.now() - totalStart,
      error: error instanceof Error ? error.message : String(error),
      triggeredBy,
    };
  }
  const buildDurationMs = Date.now() - buildStart;

  // Find .deb and .changes in parallel
  let changesFile: string | undefined;
  try {
    const [debResult, changesResult] = await Promise.all([
      limaShell(vmName, `ls -t '${profile.projectDir}'/../*.deb 2>/dev/null | head -1`),
      limaShell(vmName, `ls -t '${profile.projectDir}'/../*.changes 2>/dev/null | head -1`),
    ]);
    debFile = debResult.stdout.trim() || undefined;
    changesFile = changesResult.stdout.trim() || undefined;
  } catch {
    // No .deb found
  }

  if (!debFile) {
    return {
      success: false,
      action,
      buildDurationMs,
      installDurationMs: 0,
      postActionDurationMs: 0,
      totalDurationMs: Date.now() - totalStart,
      buildOutput,
      error: "No .deb file found after build",
      triggeredBy,
    };
  }

  // Install
  const installStart = Date.now();
  try {
    const installResult = await limaShell(vmName, `sudo dpkg -i '${debFile}'`);
    if (installResult.exitCode !== 0) {
      return {
        success: false,
        action,
        buildDurationMs,
        installDurationMs: Date.now() - installStart,
        postActionDurationMs: 0,
        totalDurationMs: Date.now() - totalStart,
        debFile,
        buildOutput,
        error: `dpkg install failed: ${installResult.stderr}`,
        triggeredBy,
      };
    }
  } catch (error) {
    return {
      success: false,
      action,
      buildDurationMs,
      installDurationMs: Date.now() - installStart,
      postActionDurationMs: 0,
      totalDurationMs: Date.now() - totalStart,
      debFile,
      error: error instanceof Error ? error.message : String(error),
      triggeredBy,
    };
  }
  const installDurationMs = Date.now() - installStart;

  // Post-action
  const postStart = Date.now();
  try {
    switch (action) {
      case SyncAction.BuildInstall:
        // No post-action
        break;
      case SyncAction.BuildInstallRestart:
        if (profile.primaryService) {
          await limaShell(vmName, `sudo systemctl restart ${profile.primaryService}`);
        }
        break;
      case SyncAction.BuildInstallDaemonReload:
        if (profile.primaryService) {
          await limaShell(
            vmName,
            `sudo systemctl daemon-reload && sudo systemctl restart ${profile.primaryService}`
          );
        } else {
          await limaShell(vmName, "sudo systemctl daemon-reload");
        }
        break;
      case SyncAction.BuildInstallFixDeps:
        await limaShell(vmName, "sudo apt-get install -f -y -qq");
        break;
    }
  } catch (error) {
    return {
      success: false,
      action,
      buildDurationMs,
      installDurationMs,
      postActionDurationMs: Date.now() - postStart,
      totalDurationMs: Date.now() - totalStart,
      debFile,
      buildOutput,
      error: `Post-action failed: ${error instanceof Error ? error.message : String(error)}`,
      triggeredBy,
    };
  }
  const postActionDurationMs = Date.now() - postStart;

  return {
    success: true,
    action,
    buildDurationMs,
    installDurationMs,
    postActionDurationMs,
    totalDurationMs: Date.now() - totalStart,
    debFile,
    changesFile,
    buildOutput,
    triggeredBy,
  };
}

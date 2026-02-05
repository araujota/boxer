import { limaShell } from "../lima/commands.js";
import { SyncAction, type ProjectProfile, type SyncResult, type DebianProjectProfile, type RpmProjectProfile } from "./types.js";
import { diagnoseBuildFailure } from "../detect/build-diagnosis.js";

// Debian-specific build deps installation
async function installDebianBuildDeps(
  vmName: string,
  profile: DebianProjectProfile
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

// RPM-specific build deps installation
async function installRpmBuildDeps(
  vmName: string,
  profile: RpmProjectProfile
): Promise<{ success: boolean; output: string }> {
  try {
    // Install rpm-build and rpmdevtools first
    const toolsResult = await limaShell(
      vmName,
      "sudo dnf install -y rpm-build rpmdevtools",
      300_000
    );
    if (toolsResult.exitCode !== 0) {
      return { success: false, output: `Failed to install rpm-build tools: ${toolsResult.stderr}` };
    }

    // Set up rpmbuild directory structure
    await limaShell(vmName, "rpmdev-setuptree");

    // Install build dependencies from spec file
    const builddepResult = await limaShell(
      vmName,
      `sudo dnf builddep -y '${profile.rpm.specFile}'`,
      300_000
    );

    return {
      success: builddepResult.exitCode === 0,
      output: builddepResult.exitCode === 0
        ? builddepResult.stdout
        : builddepResult.stderr,
    };
  } catch (error) {
    return {
      success: false,
      output: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function installBuildDeps(
  vmName: string,
  profile: ProjectProfile
): Promise<{ success: boolean; output: string }> {
  if (profile.projectType === "rpm") {
    return installRpmBuildDeps(vmName, profile);
  }
  return installDebianBuildDeps(vmName, profile);
}

// Debian-specific sync action execution
async function executeDebianSyncAction(
  vmName: string,
  profile: DebianProjectProfile,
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
        packageFile: debFile,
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
      packageFile: debFile,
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
      packageFile: debFile,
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
    packageFile: debFile,
    changesFile,
    buildOutput,
    triggeredBy,
  };
}

// RPM-specific sync action execution
async function executeRpmSyncAction(
  vmName: string,
  profile: RpmProjectProfile,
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
  let rpmFile: string | undefined;
  let srpmFile: string | undefined;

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

  // Find .rpm files in ~/rpmbuild/RPMS and SRPMS
  try {
    const [rpmResult, srpmResult] = await Promise.all([
      limaShell(vmName, "find ~/rpmbuild/RPMS -name '*.rpm' -type f 2>/dev/null | head -1"),
      limaShell(vmName, "find ~/rpmbuild/SRPMS -name '*.src.rpm' -type f 2>/dev/null | head -1"),
    ]);
    rpmFile = rpmResult.stdout.trim() || undefined;
    srpmFile = srpmResult.stdout.trim() || undefined;
  } catch {
    // No .rpm found
  }

  if (!rpmFile) {
    return {
      success: false,
      action,
      buildDurationMs,
      installDurationMs: 0,
      postActionDurationMs: 0,
      totalDurationMs: Date.now() - totalStart,
      buildOutput,
      error: "No .rpm file found after build in ~/rpmbuild/RPMS/",
      triggeredBy,
    };
  }

  // Install
  const installStart = Date.now();
  try {
    // Use dnf to install local rpm (handles dependencies)
    const installResult = await limaShell(vmName, `sudo dnf install -y '${rpmFile}'`);
    if (installResult.exitCode !== 0) {
      // Fall back to rpm -Uvh if dnf fails
      const rpmResult = await limaShell(vmName, `sudo rpm -Uvh --force '${rpmFile}'`);
      if (rpmResult.exitCode !== 0) {
        return {
          success: false,
          action,
          buildDurationMs,
          installDurationMs: Date.now() - installStart,
          postActionDurationMs: 0,
          totalDurationMs: Date.now() - totalStart,
          rpmFile,
          srpmFile,
          packageFile: rpmFile,
          buildOutput,
          error: `rpm install failed: ${rpmResult.stderr || installResult.stderr}`,
          triggeredBy,
        };
      }
    }
  } catch (error) {
    return {
      success: false,
      action,
      buildDurationMs,
      installDurationMs: Date.now() - installStart,
      postActionDurationMs: 0,
      totalDurationMs: Date.now() - totalStart,
      rpmFile,
      srpmFile,
      packageFile: rpmFile,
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
        // For RPM, run dnf to fix any dependency issues
        await limaShell(vmName, "sudo dnf install -y --best --allowerasing");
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
      rpmFile,
      srpmFile,
      packageFile: rpmFile,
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
    rpmFile,
    srpmFile,
    packageFile: rpmFile,
    buildOutput,
    triggeredBy,
  };
}

export async function executeSyncAction(
  vmName: string,
  profile: ProjectProfile,
  action: SyncAction,
  triggeredBy: string[],
  options?: { buildCommand?: string; buildTimeoutMs?: number }
): Promise<SyncResult> {
  if (profile.projectType === "rpm") {
    return executeRpmSyncAction(vmName, profile, action, triggeredBy, options);
  }
  return executeDebianSyncAction(vmName, profile, action, triggeredBy, options);
}

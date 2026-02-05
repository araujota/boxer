import { SyncAction, type ClassifiedChange, type BatchClassification, type ProjectProfile, type RpmProjectProfile } from "./types.js";

const SKIP_PATTERNS: Array<{ test: (filePath: string) => boolean; reason: string }> = [
  { test: (p) => p.startsWith(".git/") || p === ".git", reason: "Git metadata" },
  { test: (p) => p === ".gitignore", reason: "Git ignore file" },
  { test: (p) => p === ".DS_Store", reason: "macOS metadata" },
  { test: (p) => /^README[^/]*$/i.test(p), reason: "README file" },
  { test: (p) => /^LICENSE[^/]*$/i.test(p), reason: "License file" },
  { test: (p) => /^CHANGELOG[^/]*$/i.test(p) && !p.startsWith("debian/"), reason: "Changelog file" },
  { test: (p) => !p.includes("/") && p.endsWith(".md"), reason: "Root markdown file" },
  { test: (p) => p.startsWith("tests/") || p.startsWith("test/"), reason: "Test directory" },
  { test: (p) => /\.test\.[^/]+$/.test(p), reason: "Test file" },
  // Note: .spec.* files for testing, but not RPM .spec files
  { test: (p) => /\.spec\.[^/]+$/.test(p) && !p.endsWith(".spec"), reason: "Spec test file" },
  { test: (p) => p.includes("__pycache__/"), reason: "Python cache" },
  { test: (p) => p.endsWith(".pyc"), reason: "Compiled Python" },
];

export function actionPriority(action: SyncAction): number {
  switch (action) {
    case SyncAction.Skip: return 0;
    case SyncAction.BuildInstall: return 1;
    case SyncAction.BuildInstallRestart: return 2;
    case SyncAction.BuildInstallDaemonReload: return 3;
    case SyncAction.BuildInstallFixDeps: return 4;
  }
}

/**
 * Classify a change for Debian projects
 */
function classifyDebianChange(filePath: string, primaryService?: string): ClassifiedChange {
  // Tier 4: debian/control → BuildInstallFixDeps
  if (filePath === "debian/control") {
    return { filePath, action: SyncAction.BuildInstallFixDeps, reason: "Debian control file changed" };
  }

  // Tier 3: *.service files → BuildInstallDaemonReload
  if (filePath.endsWith(".service")) {
    return { filePath, action: SyncAction.BuildInstallDaemonReload, reason: "Systemd service file changed" };
  }

  // Explicit debian/changelog → BuildInstall (version bump triggers rebuild)
  if (filePath === "debian/changelog") {
    return { filePath, action: SyncAction.BuildInstall, reason: "Debian changelog version bump" };
  }

  // Tier 1: Other debian/* files → BuildInstall
  if (filePath.startsWith("debian/")) {
    return { filePath, action: SyncAction.BuildInstall, reason: "Debian packaging file changed" };
  }

  // Tier 2 or 1: Source code
  if (primaryService) {
    return { filePath, action: SyncAction.BuildInstallRestart, reason: "Source code changed (service restart)" };
  }

  return { filePath, action: SyncAction.BuildInstall, reason: "Source code changed" };
}

/**
 * Classify a change for RPM projects
 */
function classifyRpmChange(filePath: string, profile: RpmProjectProfile): ClassifiedChange {
  // Spec file changed → BuildInstallFixDeps (may have new dependencies)
  if (filePath.endsWith(".spec")) {
    return { filePath, action: SyncAction.BuildInstallFixDeps, reason: "Spec file changed" };
  }

  // Systemd service files → BuildInstallDaemonReload
  if (filePath.endsWith(".service")) {
    return { filePath, action: SyncAction.BuildInstallDaemonReload, reason: "Service file changed" };
  }

  // SOURCES directory files → BuildInstall
  if (filePath.startsWith("SOURCES/")) {
    return { filePath, action: SyncAction.BuildInstall, reason: "Source file changed" };
  }

  // SPECS directory files (non-spec) → BuildInstall
  if (filePath.startsWith("SPECS/")) {
    return { filePath, action: SyncAction.BuildInstall, reason: "Specs directory file changed" };
  }

  // rpm/ or .rpm/ directory files → BuildInstall
  if (filePath.startsWith("rpm/") || filePath.startsWith(".rpm/")) {
    return { filePath, action: SyncAction.BuildInstall, reason: "RPM packaging file changed" };
  }

  // Source code with primary service → Restart
  if (profile.primaryService) {
    return { filePath, action: SyncAction.BuildInstallRestart, reason: "Source code changed (service restart)" };
  }

  return { filePath, action: SyncAction.BuildInstall, reason: "Source code changed" };
}

export function classifyChange(filePath: string, profile: ProjectProfile): ClassifiedChange {
  // Tier 0: Skip patterns (apply to both project types)
  for (const pattern of SKIP_PATTERNS) {
    if (pattern.test(filePath)) {
      return { filePath, action: SyncAction.Skip, reason: pattern.reason };
    }
  }

  if (profile.projectType === "rpm") {
    return classifyRpmChange(filePath, profile);
  }

  return classifyDebianChange(filePath, profile.primaryService);
}

export function classifyBatch(filePaths: string[], profile: ProjectProfile): BatchClassification {
  const changes = filePaths.map((fp) => classifyChange(fp, profile));

  let resolvedAction = SyncAction.Skip;
  let skippedCount = 0;
  let actionableCount = 0;

  for (const change of changes) {
    if (change.action === SyncAction.Skip) {
      skippedCount++;
    } else {
      actionableCount++;
      if (actionPriority(change.action) > actionPriority(resolvedAction)) {
        resolvedAction = change.action;
      }
    }
  }

  return { changes, resolvedAction, skippedCount, actionableCount };
}

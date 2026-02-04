import { SyncAction, type ClassifiedChange, type BatchClassification, type ProjectProfile } from "./types.js";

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
  { test: (p) => /\.spec\.[^/]+$/.test(p), reason: "Spec file" },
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

export function classifyChange(filePath: string, profile: ProjectProfile): ClassifiedChange {
  // Tier 0: Skip patterns
  for (const pattern of SKIP_PATTERNS) {
    if (pattern.test(filePath)) {
      return { filePath, action: SyncAction.Skip, reason: pattern.reason };
    }
  }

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
  if (profile.primaryService) {
    return { filePath, action: SyncAction.BuildInstallRestart, reason: "Source code changed (service restart)" };
  }

  return { filePath, action: SyncAction.BuildInstall, reason: "Source code changed" };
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

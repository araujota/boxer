---
title: Smart Sync Engine
description: How the file watcher classifies changes and orchestrates builds
order: 30
---

# Smart Sync Engine

The smart sync engine is the core of Boxer's live-reload workflow. It watches your project directory, classifies file changes by priority, batches concurrent changes, and executes the appropriate build/install/post-action sequence.

## Change Classification

Every file change is classified into a priority tier:

| Tier | Action | Priority | Trigger |
|------|--------|----------|---------|
| 0 | Skip | Lowest | `.git/`, README, LICENSE, tests, markdown, `__pycache__` |
| 1 | BuildInstall | Low | `debian/*` files, source code (no service) |
| 2 | BuildInstallRestart | Medium | Source code (when service detected) |
| 3 | BuildInstallDaemonReload | High | `.service` files |
| 4 | BuildInstallFixDeps | Highest | `debian/control` |

When multiple files change simultaneously, the **highest-priority action wins**. For example, if both `src/main.c` and `debian/control` change at the same time, the engine runs BuildInstallFixDeps (which includes building, installing, and running `apt-get install -f`).

## Special Cases

### debian/changelog

Explicitly classified as **BuildInstall** (not skipped). This ensures version bumps trigger a rebuild.

### CHANGELOG files

Root-level `CHANGELOG*` files are skipped, but only if they're not under `debian/`. The pattern `CHANGELOG && !startsWith("debian/")` prevents accidentally skipping `debian/changelog`.

## Ignored Patterns

The watcher ignores build artifacts to prevent feedback loops:

```
**/node_modules/**     **/obj-*/**           **/*.o
**/.git/**             **/debian/tmp/**      **/*.a
**/*.deb               **/debian/.debhelper/** **/*.so
**/*.changes           **/debian/files       **/*.la
**/*.buildinfo         **/*.substvars        **/*.lo
                       **/*.debhelper.log    **/__pycache__/**
                       **/CMakeFiles/**      **/CMakeCache.txt
                       **/.cmake/**          **/builddir/**
```

## Debouncing and Batching

1. File change events are collected into a pending set
2. A debounce timer (default 2000ms) resets on each new event
3. When the timer fires, all pending changes are classified as a batch
4. If a build is already running, new changes are queued
5. After the build completes, queued changes are processed

## Sync Execution Flow

```
File Change
    |
    v
Classify (change-classifier.ts)
    |
    v
Batch & Resolve Priority (classifyBatch)
    |
    v
Build (dpkg-buildpackage in VM)
    |
    +-- Success ──> Find .deb + .changes ──> Install .deb ──> Post-action
    |
    +-- Failure ──> diagnoseBuildFailure() ──> Structured diagnosis
```

### Post-Actions

| Action | What Happens |
|--------|-------------|
| BuildInstall | Nothing (install is sufficient) |
| BuildInstallRestart | `systemctl restart <primaryService>` |
| BuildInstallDaemonReload | `systemctl daemon-reload && systemctl restart` |
| BuildInstallFixDeps | `apt-get install -f -y` |

## Build Failure Diagnosis

When a build fails, `diagnoseBuildFailure()` pattern-matches the output against known failure signatures:

| Category | Example Pattern |
|----------|----------------|
| `missing-build-dep` | `dpkg-checkbuilddeps: Unmet build dependencies` |
| `compilation-error` | `fatal error: foo.h: No such file or directory` |
| `linker-error` | `undefined reference to`, `cannot find -lfoo` |
| `test-failure` | `dh_auto_test returned exit code` |
| `quilt-patch-failure` | `quilt push failed`, `Patch does not apply` |
| `cmake-error` | `CMake Error`, `Could NOT find` |
| `meson-error` | `meson.build: ERROR`, `Dependency not found` |
| `permission-error` | `Permission denied` |
| `disk-space` | `No space left on device` |
| `timeout` | `timed out` |

Each diagnosis includes a `suggestedFix` command when possible (e.g., the apt-get install command for missing build-deps).

## SyncResult

Every sync cycle returns a structured result:

```typescript
{
  success: boolean;
  action: SyncAction;
  buildDurationMs: number;
  installDurationMs: number;
  postActionDurationMs: number;
  totalDurationMs: number;
  debFile?: string;
  changesFile?: string;
  buildOutput?: string;
  error?: string;
  diagnosis?: BuildDiagnosis;
  triggeredBy: string[];
}
```

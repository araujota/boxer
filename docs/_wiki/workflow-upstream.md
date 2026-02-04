---
title: "Workflow: Upstream Release"
description: Update a package to a new upstream version
order: 21
---

# Workflow: Upstream Release

Update an existing Debian package to a new upstream version.

## Overview

<div class="flow">
  <span class="flow-step">Detect</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Download</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">dch</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Quilt refresh</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Build</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Lint</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Test</span>
</div>

## Steps

### 1. Detect Current State

```
boxer_detect(projectDir="/path/to/mypackage")
```

Note the current version, source format, and whether quilt patches exist.

### 2. Download New Upstream

If a `debian/watch` file exists:

```
boxer_run_command(
  name="build-vm",
  command="cd /path/to/mypackage && uscan --download-current-version --force-download"
)
```

Otherwise, manually download and rename the tarball.

### 3. Update Changelog

```
boxer_changelog(
  name="build-vm",
  projectDir="/path/to/mypackage",
  action="new-version",
  version="2.0-1",
  message="New upstream release 2.0",
  distribution="unstable"
)
```

### 4. Refresh Quilt Patches

If the package uses `3.0 (quilt)` format:

```
boxer_run_command(
  name="build-vm",
  command="cd /path/to/mypackage && while quilt push; do quilt refresh; done"
)
```

If patches fail to apply, manually fix them with `quilt push -f && quilt refresh`.

### 5. Build

```
boxer_run_command(
  name="build-vm",
  command="cd /path/to/mypackage && dpkg-buildpackage -us -uc",
  timeout=600000
)
```

### 6. Lint and Test

```
boxer_lint(name="build-vm", targetFile="../mypackage_2.0-1_amd64.changes")
boxer_autopkgtest(name="build-vm", targetFile="../mypackage_2.0-1_amd64.changes")
```

### 7. Use the MCP Prompt

The `new-upstream-release` prompt automates this flow:

```
Prompt: new-upstream-release
Args:
  projectDir: "/path/to/mypackage"
  newVersion: "2.0"
  vmName: "build-vm"
```

## Common Issues

| Issue | Cause | Fix |
|-------|-------|-----|
| Quilt patches fail | Upstream changed patched files | `quilt push -f && quilt refresh` |
| New build deps | Upstream added dependencies | Update Build-Depends in control |
| New test failures | Upstream changed behavior | Update tests or use `nocheck` |
| Soname bump | Shared library major version changed | Rename binary package |

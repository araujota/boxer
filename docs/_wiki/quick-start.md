---
title: Quick Start
description: Get up and running with Boxer in minutes
order: 2
---

# Quick Start

## Using Skills (Easiest)

Skills are slash commands that orchestrate multiple tools into common workflows.

### Spin up a VM

```
/boxer-up my-vm --distro debian --version 12 --packages build-essential,devscripts
```

This creates a Debian 12 VM, starts it, and begins log streaming.

### Run a QA pipeline

```
/boxer-qa my-vm --changes ../mypackage_1.0_amd64.changes --piuparts
```

Runs lintian, autopkgtest, and piuparts with a results summary table.

### Test across distros

```
/boxer-matrix --project-dir /path/to/package --distros debian:12,debian:13,ubuntu:24.04
```

Builds and tests on all three targets in parallel.

## Using Tools Directly

### 1. Create and Start a VM

```
boxer_create(name="pkg-test", distro="debian", version="12")
boxer_start(name="pkg-test")
```

### 2. Analyze Your Project

```
boxer_detect(projectDir="/path/to/mypackage")
```

Returns: package name, version, architecture, build system, dependencies, services, changelog info, quilt patches, and more.

### 3. Start Smart Sync

```
boxer_watch(name="pkg-test", projectDir="/path/to/mypackage")
```

Now every time you save a file:
- Source code change &rarr; auto-build, install, restart service
- `debian/control` change &rarr; auto-build, install, fix deps
- `debian/changelog` change &rarr; auto-build, install

### 4. Run QA

```
boxer_lint(name="pkg-test", targetFile="../mypackage_1.0_amd64.changes")
boxer_autopkgtest(name="pkg-test", targetFile="../mypackage_1.0_amd64.changes")
```

### 5. Clean Up

```
/boxer-down my-vm
```

## Typical Session Flow

<div class="flow">
  <span class="flow-step">detect</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">create</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">start</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">watch</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">edit &amp; iterate</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">lint</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">test</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">release</span>
</div>

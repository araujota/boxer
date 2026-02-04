---
title: "Workflow: New Package"
description: Create a Debian package from upstream source
order: 20
---

# Workflow: New Package

This workflow guides you through creating a new Debian package from upstream source code.

## Overview

<div class="flow">
  <span class="flow-step">Get source</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Create VM</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">dh_make</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Edit debian/</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Build</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Lint</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Test</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Iterate</span>
</div>

## Steps

### 1. Create a Build VM

```
boxer_create(
  name="mypackage-build",
  distro="debian",
  version="12",
  packages=[
    {name: "build-essential"},
    {name: "devscripts"},
    {name: "dh-make"},
    {name: "lintian"}
  ]
)
boxer_start(name="mypackage-build")
```

### 2. Prepare the Source

Download and rename the upstream tarball:

```
boxer_run_command(
  name="mypackage-build",
  command="cd /tmp && wget https://example.com/mypackage-1.0.tar.gz && mv mypackage-1.0.tar.gz mypackage_1.0.orig.tar.gz && tar xzf mypackage_1.0.orig.tar.gz"
)
```

### 3. Generate Skeleton

```
boxer_run_command(
  name="mypackage-build",
  command="cd /tmp/mypackage-1.0 && dh_make -s -y"
)
```

### 4. Edit debian/ Files

Use the `boxer://reference/control-templates` resource for templates matching your package type (CLI, daemon, library, Python, etc.).

Key files to edit:
- `debian/control` &mdash; package metadata and dependencies
- `debian/rules` &mdash; build system configuration
- `debian/copyright` &mdash; DEP-5 format
- `debian/changelog` &mdash; initial entry

### 5. Build

```
boxer_run_command(
  name="mypackage-build",
  command="cd /tmp/mypackage-1.0 && dpkg-buildpackage -us -uc",
  timeout=600000
)
```

### 6. Lint

```
boxer_lint(
  name="mypackage-build",
  targetFile="/tmp/mypackage_1.0-1_amd64.changes"
)
```

Fix any E: errors, then rebuild and re-lint.

### 7. Install and Test

```
boxer_install_package(
  name="mypackage-build",
  debPath="/tmp/mypackage_1.0-1_amd64.deb"
)
```

### 8. Use the MCP Prompt

Alternatively, use the `package-from-scratch` prompt which automates this entire workflow:

```
Prompt: package-from-scratch
Args:
  sourceUrl: "https://example.com/mypackage-1.0.tar.gz"
  packageName: "mypackage"
  packageType: "cli"
  distro: "debian"
  distroVersion: "12"
```

## Package Type Guidelines

| Type | Section | Key Build-Depends | Notes |
|------|---------|-------------------|-------|
| CLI tool | utils | debhelper-compat | Standard `dh $@` rules |
| Daemon | net | debhelper-compat | Add .service file, adduser in Depends |
| Library | libs | debhelper-compat | Split into libfoo1 + libfoo-dev |
| Python | python | dh-python, python3-all | Use `dh $@ --with python3` |
| Config | admin | debhelper-compat | Architecture: all, Multi-Arch: foreign |

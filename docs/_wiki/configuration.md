---
title: Configuration
description: VM configuration, hot/cold changes, and data directories
order: 34
---

# Configuration

## VM Configuration

Each VM's configuration is persisted to `~/.boxer/configs/{name}.json`. The config is created during `boxer_create` and updated via `boxer_configure`.

### Config Fields

| Field | Type | Mutable | Hot/Cold |
|-------|------|---------|----------|
| `name` | string | No | — |
| `createdAt` | string | No | — |
| `updatedAt` | string | Auto | — |
| `distro` | string | Yes | Cold |
| `version` | string | Yes | Cold |
| `customImageUrl` | string | Yes | Cold |
| `cpus` | number | Yes | Cold |
| `memory` | string | Yes | Cold |
| `disk` | string | Yes | Cold |
| `packages` | PackageSpec[] | Yes | Hot |
| `provisionScripts` | string[] | Yes | Cold |

### Hot vs Cold Changes

**Hot changes** are applied to a running VM without restart:
- **packages**: `apt-get install` for new packages, `apt-get remove` for removed ones

**Cold changes** require destroying and recreating the VM:
- **distro/version**: Different base image
- **cpus/memory/disk**: VM resource allocation
- **provisionScripts**: Setup scripts run during creation

Use `dryRun=true` on `boxer_configure` to preview changes before applying.

## Lima Configuration

Boxer generates Lima YAML configs with these defaults:

| Setting | Default | Notes |
|---------|---------|-------|
| Mount type | `reverse-sshfs` | Efficient host filesystem access |
| Journal remote | Installed | Enables log streaming |
| ccache | Installed + PATH configured | Build acceleration (disable with `enableCcache: false`) |

### Cross-Architecture

Use `arch` on `boxer_create` to specify a non-host architecture:

```
boxer_create(name="arm-test", distro="debian", version="12", arch="aarch64")
```

This filters cloud images to the requested architecture. Lima uses QEMU for cross-arch emulation.

## Data Directories

All persistent data is stored under `~/.boxer/`:

### ~/.boxer/configs/

VM configuration JSON files. One file per VM.

```json
{
  "name": "my-vm",
  "createdAt": "2025-01-15T10:00:00.000Z",
  "updatedAt": "2025-01-15T12:00:00.000Z",
  "distro": "debian",
  "version": "12",
  "cpus": 2,
  "memory": "2GiB",
  "disk": "10GiB",
  "packages": [{"name": "build-essential"}]
}
```

### ~/.boxer/sessions/

Session persistence for server restart recovery. Contains VM runtime state:

```json
{
  "vmName": "my-vm",
  "savedAt": "2025-01-15T12:00:00.000Z",
  "projectDir": "/path/to/project",
  "primaryService": "myservice",
  "buildCommand": "dpkg-buildpackage -us -uc",
  "logStreamerRunning": true,
  "smartWatcherRunning": true
}
```

On server startup, `recoverSessions()` scans this directory, cross-references running Lima VMs, and reconnects log streamers.

### ~/.boxer/checkpoints/{vmName}/

Package state checkpoint snapshots. Each checkpoint captures:
- `dpkg --get-selections` (full package state)
- APT sources configuration
- List of .deb files present
- Custom notes

```json
{
  "id": "a1b2c3d4",
  "vmName": "my-vm",
  "createdAt": "2025-01-15T12:00:00.000Z",
  "label": "before-upgrade",
  "installedPackageCount": 342,
  "packageSelections": "...",
  "aptSourcesList": "...",
  "debFilesPresent": ["/tmp/mypackage_1.0_amd64.deb"]
}
```

## Marker Files

Boxer uses marker files inside VMs at `/opt/boxer-venv/.boxer-installed-*` to track what's been installed:

| Marker | Created By |
|--------|------------|
| `.boxer-installed-testinfra` | boxer_test_setup |
| `.boxer-installed-beakerlib` | boxer_test_setup |
| `.boxer-installed-molecule` | boxer_test_setup |
| `.boxer-installed-lintian` | boxer_lint |
| `.boxer-installed-autopkgtest` | boxer_autopkgtest |
| `.boxer-installed-devscripts` | boxer_changelog |
| `.boxer-installed-piuparts` | boxer_piuparts |

This makes all install operations idempotent. Calling `boxer_lint` twice won't reinstall lintian.

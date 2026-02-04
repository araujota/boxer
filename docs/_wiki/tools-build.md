---
title: Build & Sync Tools
description: Tools for project detection, building, and smart sync
order: 11
---

# Build & Sync Tools

## boxer_detect

Deep analysis of a Debian source package directory.

| Parameter | Type | Description |
|-----------|------|-------------|
| `projectDir` | string | Path to the project root |

Returns a comprehensive `ProjectProfile` including:

- **Package metadata**: name, version, distribution, architecture, binary packages
- **Dependencies**: both simple names and full specs with version constraints
- **Build system**: dh-default, dh-cmake, dh-meson, dh-python, dh-golang, cdbs, raw-make
- **dh addons**: extracted from `--with` flags in `debian/rules`
- **Override targets**: all `override_dh_*` targets found
- **Services**: systemd units with parsed ExecStart, Type, User, Restart, After, WantedBy
- **Maintainer scripts**: preinst, postinst, prerm, postrm
- **Changelog**: parsed entries with version, distribution, urgency, changes
- **Source format**: `3.0 (quilt)`, native, etc.
- **Quilt patches**: count and names from `debian/patches/series`
- **git-buildpackage**: detected via `.gbp.conf` and branch analysis
- **Build command**: derived from detection (gbp, cmake/meson parallelism, or default dpkg-buildpackage)

## boxer_watch

Two-mode file watcher for continuous development.

### Smart Mode (recommended)

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `name` | string | — | VM name |
| `projectDir` | string | — | Project directory |
| `restartService` | string | — | Override primary service |
| `debounceMs` | number | `2000` | Debounce interval |
| `buildCommand` | string | — | Override build command |
| `buildTimeoutMs` | number | — | Build timeout |
| `installBuildDeps` | boolean | `true` | Install build deps on start |

On every file change, the smart sync engine:
1. Classifies the change by priority tier
2. Batches concurrent changes
3. Builds the package in the VM
4. Discovers `.deb` and `.changes` output
5. Installs the `.deb`
6. Takes the appropriate post-action (restart, daemon-reload, fix deps)
7. Returns structured timing breakdown

### Legacy Mode

Watches a directory for `.deb` files and auto-installs them into the VM.

| Parameter | Type | Description |
|-----------|------|-------------|
| `name` | string | VM name |
| `watchDir` | string | Host directory to watch |
| `restartService` | string | Service to restart after install |

## boxer_install_package

Install `.deb` packages in a VM with advanced features.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `name` | string | — | VM name |
| `debPath` | string | — | Path to .deb file or directory |
| `fixDeps` | boolean | `true` | Fix dependencies after install |
| `binaryPackage` | string | — | Find .deb by binary package name pattern |
| `listOnly` | boolean | `false` | List .deb files without installing |

## boxer_run_command

Execute a shell command inside the VM.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `name` | string | — | VM name |
| `command` | string | — | Shell command |
| `timeout` | number | `120000` | Timeout in ms |

## boxer_run_tests

Like `boxer_run_command` but with a 10-minute default timeout and summary output (last 20 lines highlighted).

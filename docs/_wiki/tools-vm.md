---
title: VM Lifecycle Tools
description: Tools for creating, starting, stopping, and managing VMs
order: 10
---

# VM Lifecycle Tools

## boxer_create

Create a new Lima VM provisioned for Debian package work.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `name` | string | *required* | VM instance name |
| `distro` | string | `"debian"` | Distribution (`debian`, `ubuntu`) |
| `version` | string | `"12"` | Version (`12`, `13`, `22.04`, `24.04`) |
| `cpus` | number | `2` | CPU count (1-16) |
| `memory` | string | `"2GiB"` | Memory allocation |
| `disk` | string | `"10GiB"` | Disk size |
| `packages` | array | `[]` | Additional apt packages |
| `customImageUrl` | string | — | Custom cloud image URL |
| `provisionScripts` | string[] | — | Additional setup scripts |
| `arch` | string | — | Target architecture (`x86_64`, `aarch64`) |

VMs are provisioned with `systemd-journal-remote` (for log streaming) and `ccache` (for build acceleration) by default.

## boxer_start

Start a VM and set up supporting infrastructure.

| Parameter | Type | Description |
|-----------|------|-------------|
| `name` | string | VM name |

Creates a tmux session (`boxer-<name>`), starts a `LogStreamer` for real-time journal logs, and persists the session for recovery.

## boxer_stop

Graceful shutdown with full resource cleanup.

| Parameter | Type | Description |
|-----------|------|-------------|
| `name` | string | VM name |

Stops: file watcher, smart watcher, log streamer, tmux session, Lima VM. Deletes the session persistence file.

## boxer_destroy

Permanent deletion of a VM and all associated state.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `name` | string | — | VM name |
| `force` | boolean | `false` | Force deletion even if running |

Removes: Lima instance, in-memory state, config file, session file.

## boxer_status

Query status of one or all VMs.

| Parameter | Type | Description |
|-----------|------|-------------|
| `name` | string (optional) | Specific VM, or omit for all |

Returns: Lima status, architecture, resources, tmux session state, log streamer state, watcher state, sync count.

## boxer_configure

Update VM configuration with hot/cold change detection.

| Parameter | Type | Description |
|-----------|------|-------------|
| `name` | string | VM name |
| `packages` | array | Updated package list (hot change) |
| `distro`, `version`, `cpus`, `memory`, `disk` | various | Cold changes (require rebuild) |
| `dryRun` | boolean | Preview changes without applying |

**Hot changes** (packages) are applied live via `apt-get`. **Cold changes** (distro, resources) destroy and recreate the VM.

## boxer_list_images

List available built-in cloud images.

| Parameter | Type | Description |
|-----------|------|-------------|
| `distro` | string (optional) | Filter by distribution |

Returns all supported distro/version/architecture combinations.

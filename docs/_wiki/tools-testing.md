---
title: Testing & State Tools
description: Test frameworks, checkpoints, matrix testing, and logs
order: 13
---

# Testing & State Tools

## boxer_test_setup

Install test frameworks inside the VM. Idempotent via marker files.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `name` | string | — | VM name |
| `framework` | enum | — | `testinfra`, `beakerlib`, or `molecule` |
| `force` | boolean | `false` | Reinstall even if already installed |

### Framework Details

| Framework | Installs | Marker File |
|-----------|----------|-------------|
| testinfra | Python venv + pytest-testinfra | `.boxer-installed-testinfra` |
| beakerlib | git + make + beakerlib from source | `.boxer-installed-beakerlib` |
| molecule | Python venv + molecule + ansible-core + testinfra | `.boxer-installed-molecule` |

## boxer_test

Run tests with structured pass/fail results.

| Parameter | Type | Description |
|-----------|------|-------------|
| `name` | string | VM name |
| `framework` | enum | Test framework |
| `testPath` | string | Path to test file or directory |

Returns `TestResult` with per-test case status (passed/failed/skipped/error), summary counts, and timing.

## boxer_test_init

Generate Molecule scaffold with a delegated driver targeting the boxer VM.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `projectDir` | string | — | Project directory |
| `scenario` | string | `"default"` | Molecule scenario name |
| `includeTests` | boolean | `true` | Generate sample testinfra test |

Creates: `molecule.yml`, `converge.yml`, `create.yml`, `destroy.yml`, and optionally `tests/test_default.py`.

## boxer_checkpoint

Save and restore package state snapshots.

| Parameter | Type | Description |
|-----------|------|-------------|
| `name` | string | VM name |
| `action` | enum | `create`, `restore`, `list`, `delete` |
| `checkpointId` | string | Checkpoint ID (for restore/delete) |
| `label` | string | Label (for create) |
| `notes` | string | Custom notes |

### How It Works

**Create**: Captures `dpkg --get-selections`, apt sources, and .deb file list. Saved to `~/.boxer/checkpoints/{vm}/{id}.json`.

**Restore**: Writes selections back via `dpkg --set-selections && apt-get dselect-upgrade -y`. Reports packages added/removed.

## boxer_matrix

Run tests across multiple distribution targets in parallel.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `targets` | array | — | `[{distro, version}]` objects |
| `testCommand` | string | — | Command to run in each VM |
| `debPath` | string | — | Host .deb to copy into VMs |
| `setupCommand` | string | — | Run before testCommand |
| `timeout` | number | `600000` | Per-VM timeout |
| `cleanup` | boolean | `true` | Delete VMs after testing |

Creates temporary VMs (`boxer-matrix-{distro}-{version}-{i}`), runs all tests in parallel, and returns a comparison table.

## boxer_logs

View logs from multiple sources.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `name` | string | — | VM name |
| `lines` | number | `50` | Number of lines |
| `service` | string | — | Filter by systemd unit |
| `since` | string | — | Time filter |
| `source` | enum | `"journal"` | Log source |

### Log Sources

| Source | File | Use Case |
|--------|------|----------|
| `journal` | systemd journal | Service logs, boot messages |
| `dpkg` | `/var/log/dpkg.log` | Package install/remove history |
| `apt-history` | `/var/log/apt/history.log` | APT operation history |
| `apt-term` | `/var/log/apt/term.log` | APT terminal output |

Journal logs use the in-memory buffer when available (no filtering) for faster response, falling back to `journalctl` when filters are applied.

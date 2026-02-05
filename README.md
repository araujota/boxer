# Boxer

A Claude Code plugin that provides live-reload Lima VMs for building, testing, and QA-checking Linux packages. Boxer supports both **Debian/Ubuntu (.deb)** and **Fedora/RHEL/Rocky/Alma/Amazon Linux (.rpm)** packages, giving Claude full control over the packaging lifecycle through 27 MCP tools, 8 reference resources, 8 workflow prompts, and 6 orchestration skills.

## What Boxer Does

Boxer creates lightweight Linux VMs (via [Lima](https://lima-vm.io/)) and exposes every step of the Linux packaging workflow as MCP tools. Claude can:

- **Create and manage VMs** across 14 distro versions (Debian, Ubuntu, Fedora, CentOS Stream, Rocky, AlmaLinux, Amazon Linux)
- **Auto-detect package format** — automatically detects .deb or .rpm projects and uses the right tooling
- **Detect project structure** — parses `debian/control`, `*.spec` files, changelog, quilt patches, git-buildpackage config, and systemd services
- **Smart sync** — watches your project directory, auto-builds on change, installs the package, restarts services, fixes deps
- **Run lintian/rpmlint** — structured results grouped by severity with inline descriptions
- **Run autopkgtest** — DEP-8 test execution with per-test pass/fail (Debian)
- **Run piuparts** — install/upgrade/purge lifecycle verification (Debian)
- **Manage changelogs** — version bumps, NMU, backports via dch (Debian) or rpmdev-bumpspec (RPM)
- **Test across distros** — parallel matrix builds on multiple distro versions
- **Checkpoint and restore** — snapshot package state for safe experimentation
- **Run infrastructure tests** — testinfra, BeakerLib, Molecule frameworks

## Requirements

- **macOS** (Lima runs on macOS via QEMU)
- **Node.js** >= 18
- **[Lima](https://lima-vm.io/)** (`brew install lima`)
- **tmux** (`brew install tmux`)
- **Claude Code** (Claude's official CLI)

## Installation

```bash
# Install system dependencies
brew install lima tmux

# Clone and build
git clone https://github.com/araujota/boxer.git
cd boxer
npm install
npm run build
```

### Register with Claude Code

Boxer registers itself as a Claude Code plugin via `.claude-plugin/plugin.json`. Place the project directory where Claude Code can discover it, or add it manually:

```json
{
  "mcpServers": {
    "boxer": {
      "command": "node",
      "args": ["/path/to/boxer/dist/server.js"]
    }
  }
}
```

## Quick Start

### Using Skills (Recommended)

Skills are slash commands that orchestrate multiple tools:

```
/boxer-up my-vm --distro fedora --version 40 --packages rpm-build,rpmdevtools
```

This creates a VM, starts it, and begins log streaming in one step.

```
/boxer-qa my-vm --changes ../mypackage_1.0_amd64.changes --piuparts
```

Runs lintian, autopkgtest, and piuparts in sequence with a summary table.

### Using Tools Directly

```
# Create and start a VM (Debian)
boxer_create(name="deb-test", distro="debian", version="12")
boxer_start(name="deb-test")

# Create and start a VM (Fedora)
boxer_create(name="rpm-test", distro="fedora", version="40")
boxer_start(name="rpm-test")

# Detect your project (auto-detects deb or rpm)
boxer_detect(projectDir="/path/to/mypackage")

# Start smart sync — auto-builds on every file change
boxer_watch(name="deb-test", projectDir="/path/to/mypackage")

# Run QA checks (Debian)
boxer_lint(name="deb-test", targetFile="../mypackage_1.0_amd64.changes")
boxer_autopkgtest(name="deb-test", targetFile="../mypackage_1.0_amd64.changes")

# Run QA checks (RPM)
boxer_rpmlint(name="rpm-test", targetFile="~/rpmbuild/RPMS/x86_64/mypackage-1.0-1.fc40.x86_64.rpm")
```

## Tool Reference

### VM Lifecycle

| Tool | Description |
|------|-------------|
| `boxer_create` | Create a Lima VM (distro, version, cpus, memory, disk, arch, packages) |
| `boxer_start` | Start VM + tmux session + log streamer |
| `boxer_stop` | Graceful shutdown with resource cleanup |
| `boxer_destroy` | Permanent deletion |
| `boxer_status` | Status of one or all VMs |
| `boxer_configure` | Hot (packages) and cold (distro/resources) config updates |
| `boxer_list_images` | Available cloud images (14 distro versions) |

### Build & Sync

| Tool | Description |
|------|-------------|
| `boxer_detect` | Analyze project — auto-detects deb/rpm, parses metadata, finds services |
| `boxer_watch` | Smart sync (auto-build/install/restart) for both deb and rpm projects |
| `boxer_install_package` | Install .deb or .rpm with optional binary package search |
| `boxer_run_command` | Execute shell command in VM (2 min timeout) |
| `boxer_run_tests` | Execute test command in VM (10 min timeout) |

### QA & Packaging (Cross-Platform)

| Tool | Description |
|------|-------------|
| `boxer_pkg_lint` | Unified linter — delegates to lintian (deb) or rpmlint (rpm) |
| `boxer_init_package` | Scaffold new package from template (deb or rpm format) |
| `boxer_repo` | Manage repos — apt/PPA (deb), dnf/COPR (rpm), GPG keys |

### QA & Packaging (Debian-Specific)

| Tool | Description |
|------|-------------|
| `boxer_lint` | Lintian with structured severity grouping and descriptions |
| `boxer_autopkgtest` | DEP-8 autopkgtest with per-test results |
| `boxer_changelog` | dch wrapper — new-version, append, nmu, backport, finalize |
| `boxer_piuparts` | Install/upgrade/purge lifecycle testing |

### QA & Packaging (RPM-Specific)

| Tool | Description |
|------|-------------|
| `boxer_rpmlint` | rpmlint with structured error/warning parsing |
| `boxer_rpm_changelog` | rpmdev-bumpspec wrapper — bump version/release, append entries |

### Testing & State

| Tool | Description |
|------|-------------|
| `boxer_test_setup` | Install testinfra, beakerlib, or molecule (idempotent) |
| `boxer_test` | Run framework tests with structured results |
| `boxer_test_init` | Scaffold Molecule project |
| `boxer_checkpoint` | Save/restore/list/delete package state snapshots |
| `boxer_matrix` | Parallel multi-distro test execution |
| `boxer_logs` | Journal, dpkg, apt-history, apt-term logs |

## Skills

| Skill | Description |
|-------|-------------|
| `/boxer-up` | Create + start + optionally watch a VM |
| `/boxer-down` | Stop or destroy a VM with cleanup |
| `/boxer-test` | Install frameworks and run tests |
| `/boxer-qa` | Lintian + autopkgtest + piuparts pipeline |
| `/boxer-release` | Pre-upload checklist (changelog, build, lint, tests, copyright) |
| `/boxer-matrix` | Build and test across multiple distros |

## MCP Resources

Static reference documents available to Claude during conversations:

| URI | Content |
|-----|---------|
| `boxer://reference/debian-packaging` | Control fields, rules patterns, changelog format, lintian tags, DEP-5 |
| `boxer://reference/control-templates` | debian/control templates (CLI, daemon, library, Python, meta, config) |
| `boxer://reference/rpm-packaging` | Spec file structure, macros, rpmlint checks, changelog format |
| `boxer://reference/rpm-spec-templates` | RPM spec templates (CLI, daemon, library, Python, Go, Rust) |
| `boxer://reference/boxer-workflows` | Tool inventory, workflow guides (new package, upstream, backport, NMU, QA) |
| `boxer://reference/test-writing` | Testinfra, BeakerLib, autopkgtest, Molecule guides with examples |
| `boxer://reference/common-errors` | Error-to-solution mapping for boxer, dpkg, rpmbuild, apt, dnf, lintian, rpmlint |
| `boxer:///{vmName}/state` | Live VM state (dynamic — packages, disk, config, sync status) |

## MCP Prompts

Pre-built workflows Claude can execute:

| Prompt | Description |
|--------|-------------|
| `package-from-scratch` | Create a new Debian package from upstream source |
| `rpm-package-from-scratch` | Create a new RPM package from upstream source |
| `new-upstream-release` | Update to new upstream version |
| `full-qa-pipeline` | Complete QA: lintian + autopkgtest + piuparts + copyright |
| `debug-build-failure` | Diagnose and fix build failures |
| `prepare-upload` | Pre-upload checklist for Debian archive |
| `backport` | Backport a package to an older distribution |
| `fix-lintian` | Systematically fix lintian errors and warnings |

## Smart Sync

When `boxer_watch` is given a `projectDir`, it monitors file changes and takes the appropriate action:

### Debian Projects

| Change | Action |
|--------|--------|
| `debian/control` | Build + install + fix deps (highest priority) |
| `*.service` files | Build + install + daemon-reload + restart |
| `debian/changelog` | Build + install |
| Other `debian/*` | Build + install |
| Source code (with service) | Build + install + restart |
| Source code (no service) | Build + install |

### RPM Projects

| Change | Action |
|--------|--------|
| `*.spec` files | Build + install + fix deps (highest priority) |
| `*.service` files | Build + install + daemon-reload + restart |
| `SOURCES/*` or `SPECS/*` | Build + install |
| `rpm/` or `.rpm/` | Build + install |
| Source code (with service) | Build + install + restart |
| Source code (no service) | Build + install |

Changes during an active build are queued. Build artifacts are ignored to prevent loops.

Build failures produce structured diagnoses with category classification and suggested fix commands.

## Supported Distros

### Debian/Ubuntu (deb packages, apt)

| Distribution | Version | Codename | Architectures |
|-------------|---------|----------|---------------|
| Debian | 12 | bookworm | x86_64, aarch64 |
| Debian | 13 | trixie | x86_64, aarch64 |
| Ubuntu | 22.04 | jammy | x86_64, aarch64 |
| Ubuntu | 24.04 | noble | x86_64, aarch64 |

### Fedora/RHEL (rpm packages, dnf/yum)

| Distribution | Version | Architectures |
|-------------|---------|---------------|
| Fedora | 40 | x86_64, aarch64 |
| Fedora | 41 | x86_64, aarch64 |
| CentOS Stream | 9 | x86_64, aarch64 |
| Rocky Linux | 8 | x86_64, aarch64 |
| Rocky Linux | 9 | x86_64, aarch64 |
| AlmaLinux | 8 | x86_64, aarch64 |
| AlmaLinux | 9 | x86_64, aarch64 |
| Amazon Linux | 2 | x86_64, aarch64 |
| Amazon Linux | 2023 | x86_64, aarch64 |

Cross-architecture builds are supported via `arch` parameter on `boxer_create`.

## Architecture

```
src/
  server.ts              # MCP server entry — registers tools, resources, prompts
  tools/                  # 27 MCP tool handlers (Zod schemas + formatToolError)
  detect/                 # Project analysis (debian-analyzer, rpm-analyzer, diagnosis)
  sync/                   # Smart sync engine (classifier, watcher, executor)
  lint/                   # Lintian + autopkgtest (types, parsers, installers)
  testing/                # Test frameworks (testinfra, beakerlib, molecule, piuparts)
  checkpoint/             # Package state snapshots
  matrix/                 # Multi-distro parallel test runner
  state/                  # VM state + session persistence/recovery
  resources/              # 8 MCP resources (7 static references + 1 dynamic)
  prompts/                # 8 MCP prompts (packaging workflows)
  lima/                   # Lima VM management (config, commands, images)
  config/                 # VM configuration persistence and diffing
  logs/                   # Real-time journal log streaming
  tmux/                   # Tmux session management
  watcher/                # Legacy .deb file watcher
  utils/                  # BoxerError, exec wrapper, prerequisites
skills/                   # 6 Claude Code skills (SKILL.md files)
.claude-plugin/           # Plugin manifest
```

## Session Recovery

Boxer persists session state to `~/.boxer/sessions/`. On server restart, it automatically reconnects to running VMs — re-establishing log streamers for any VMs that are still alive. Sessions are cleaned up when VMs are stopped or destroyed.

## Configuration Paths

| Path | Purpose |
|------|---------|
| `~/.boxer/configs/` | VM configuration files |
| `~/.boxer/sessions/` | Session persistence for recovery |
| `~/.boxer/checkpoints/` | Package state checkpoints |

## License

MIT

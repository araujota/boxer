# Boxer

A Claude Code plugin that provides live-reload Lima VMs for building, testing, and QA-checking Debian packages. Boxer gives Claude full control over the packaging lifecycle through 23 MCP tools, 6 reference resources, 7 workflow prompts, and 6 orchestration skills.

## What Boxer Does

Boxer creates lightweight Linux VMs (via [Lima](https://lima-vm.io/)) and exposes every step of the Debian packaging workflow as MCP tools. Claude can:

- **Create and manage VMs** across Debian 12/13 and Ubuntu 22.04/24.04
- **Detect project structure** — parses `debian/control`, `debian/rules`, changelog, quilt patches, git-buildpackage config, and systemd services
- **Smart sync** — watches your project directory, auto-builds on change, installs the .deb, restarts services, fixes deps
- **Run lintian** — structured results grouped by severity with inline descriptions
- **Run autopkgtest** — DEP-8 test execution with per-test pass/fail
- **Run piuparts** — install/upgrade/purge lifecycle verification
- **Manage changelogs** — version bumps, NMU, backports, finalization via dch
- **Test across distros** — parallel matrix builds on multiple Debian/Ubuntu versions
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
git clone https://github.com/your-org/boxer.git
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
/boxer-up my-vm --distro debian --version 12 --packages build-essential,devscripts
```

This creates a VM, starts it, and begins log streaming in one step.

```
/boxer-qa my-vm --changes ../mypackage_1.0_amd64.changes --piuparts
```

Runs lintian, autopkgtest, and piuparts in sequence with a summary table.

### Using Tools Directly

```
# Create and start a VM
boxer_create(name="pkg-test", distro="debian", version="12")
boxer_start(name="pkg-test")

# Detect your project
boxer_detect(projectDir="/path/to/mypackage")

# Start smart sync — auto-builds on every file change
boxer_watch(name="pkg-test", projectDir="/path/to/mypackage")

# Run QA checks
boxer_lint(name="pkg-test", targetFile="../mypackage_1.0_amd64.changes")
boxer_autopkgtest(name="pkg-test", targetFile="../mypackage_1.0_amd64.changes")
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
| `boxer_list_images` | Available cloud images |

### Build & Sync

| Tool | Description |
|------|-------------|
| `boxer_detect` | Analyze project — control, rules, changelog, services, build system, gbp, quilt |
| `boxer_watch` | Smart sync (auto-build/install/restart) or legacy .deb watcher |
| `boxer_install_package` | Install .deb with optional binary package search and list mode |
| `boxer_run_command` | Execute shell command in VM (2 min timeout) |
| `boxer_run_tests` | Execute test command in VM (10 min timeout) |

### QA & Packaging

| Tool | Description |
|------|-------------|
| `boxer_lint` | Lintian with structured severity grouping and inline descriptions |
| `boxer_autopkgtest` | DEP-8 autopkgtest with per-test results |
| `boxer_changelog` | dch wrapper — new-version, append, nmu, backport, finalize |
| `boxer_piuparts` | Install/upgrade/purge lifecycle testing |
| `boxer_repo` | Manage apt sources, PPAs, GPG keys |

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
| `boxer://reference/boxer-workflows` | Tool inventory, workflow guides (new package, upstream, backport, NMU, QA) |
| `boxer://reference/test-writing` | Testinfra, BeakerLib, autopkgtest, Molecule guides with examples |
| `boxer://reference/control-templates` | debian/control templates (CLI, daemon, library, Python, meta, config) |
| `boxer://reference/common-errors` | Error-to-solution mapping for boxer, dpkg, apt, lintian |
| `boxer:///{vmName}/state` | Live VM state (dynamic — packages, disk, config, sync status) |

## MCP Prompts

Pre-built workflows Claude can execute:

| Prompt | Description |
|--------|-------------|
| `package-from-scratch` | Create a new package from upstream source |
| `new-upstream-release` | Update to new upstream version |
| `full-qa-pipeline` | Complete QA: lintian + autopkgtest + piuparts + copyright |
| `debug-build-failure` | Diagnose and fix build failures |
| `prepare-upload` | Pre-upload checklist for Debian archive |
| `backport` | Backport a package to an older distribution |
| `fix-lintian` | Systematically fix lintian errors and warnings |

## Smart Sync

When `boxer_watch` is given a `projectDir`, it monitors file changes and takes the appropriate action:

| Change | Action |
|--------|--------|
| `debian/control` | Build + install + fix deps (highest priority) |
| `*.service` files | Build + install + daemon-reload + restart |
| `debian/changelog` | Build + install |
| Other `debian/*` | Build + install |
| Source code (with service) | Build + install + restart |
| Source code (no service) | Build + install |
| `.git/`, README, tests, etc. | Skip |

Changes during an active build are queued. Build artifacts (`obj-*`, `debian/tmp`, `*.o`, `CMakeFiles/`, etc.) are ignored to prevent loops.

Build failures produce structured diagnoses with category classification (`missing-build-dep`, `compilation-error`, `linker-error`, `test-failure`, `quilt-patch-failure`, `cmake-error`, `meson-error`, `permission-error`, `disk-space`, `timeout`) and suggested fix commands.

## Architecture

```
src/
  server.ts              # MCP server entry — registers tools, resources, prompts
  tools/                  # 23 MCP tool handlers (Zod schemas + formatToolError)
  detect/                 # Project analysis (control, rules, gbp, quilt, diagnosis)
  sync/                   # Smart sync engine (classifier, watcher, executor)
  lint/                   # Lintian + autopkgtest (types, parsers, installers)
  testing/                # Test frameworks (testinfra, beakerlib, molecule, piuparts)
  checkpoint/             # Package state snapshots
  matrix/                 # Multi-distro parallel test runner
  state/                  # VM state + session persistence/recovery
  resources/              # 6 MCP resources (5 static references + 1 dynamic)
  prompts/                # 7 MCP prompts (packaging workflows)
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

## Supported Distros

| Distribution | Version | Codename | Architectures |
|-------------|---------|----------|---------------|
| Debian | 12 | bookworm | x86_64, aarch64 |
| Debian | 13 | trixie | x86_64, aarch64 |
| Ubuntu | 22.04 | jammy | x86_64, aarch64 |
| Ubuntu | 24.04 | noble | x86_64, aarch64 |

Cross-architecture builds are supported via `arch` parameter on `boxer_create`.

## Configuration Paths

| Path | Purpose |
|------|---------|
| `~/.boxer/configs/` | VM configuration files |
| `~/.boxer/sessions/` | Session persistence for recovery |
| `~/.boxer/checkpoints/` | Package state checkpoints |

## License

MIT

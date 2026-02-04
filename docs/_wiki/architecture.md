---
title: Architecture
description: How Boxer is structured internally
order: 3
---

# Architecture

## High-Level Design

Boxer is an MCP (Model Context Protocol) server that exposes Debian packaging workflows as tools, resources, and prompts. It manages Lima VMs and coordinates builds, tests, and QA checks.

```
Claude Code
    |
    v
MCP Protocol (stdio)
    |
    v
Boxer MCP Server (src/server.ts)
    |
    +-- Tools (23)      -- VM lifecycle, build, QA, testing
    +-- Resources (6)   -- Static references + live VM state
    +-- Prompts (7)     -- Pre-built packaging workflows
    |
    v
Lima (limactl)
    |
    v
QEMU VMs (Debian / Ubuntu)
```

## Source Layout

```
src/
  server.ts              # Entry point: registers tools, resources, prompts
  tools/                 # 23 MCP tool handlers
    index.ts             # Tool registration
    boxer-create.ts      # VM creation
    boxer-lint.ts        # Lintian integration
    boxer-matrix.ts      # Multi-distro testing
    ...
  detect/                # Project analysis
    debian-analyzer.ts   # Parse debian/control, changelog, services
    project-detector.ts  # Orchestrates all detection
    rules-analyzer.ts    # Parse debian/rules for build system
    gbp-detector.ts      # Detect git-buildpackage
    quilt-detector.ts    # Detect source format and patches
    build-diagnosis.ts   # Classify build failures
  sync/                  # Smart sync engine
    types.ts             # Core types (SyncAction, ProjectProfile, etc.)
    change-classifier.ts # Priority-based change classification
    smart-watcher.ts     # Chokidar watcher with debouncing
    sync-engine.ts       # Build + install + post-action executor
  lint/                  # Debian QA tools
    types.ts             # Lintian types
    parser.ts            # Lintian output parser
    install.ts           # Lintian installer
    autopkgtest-*.ts     # Autopkgtest types, parser, installer
    dch-install.ts       # Devscripts installer
  testing/               # Infrastructure test frameworks
    types.ts             # TestResult, TestFramework
    install.ts           # Framework installers (testinfra, beakerlib, molecule)
    piuparts.ts          # Install/purge lifecycle testing
    parsers/             # Framework-specific output parsers
  checkpoint/            # Package state snapshots
  matrix/                # Multi-distro parallel runner
  state/                 # VM state + session persistence
  resources/             # MCP resources (static + dynamic)
  prompts/               # MCP prompts (packaging workflows)
  lima/                  # Lima VM management
  config/                # VM config persistence and diffing
  logs/                  # Journal log streaming
  tmux/                  # Terminal session management
  utils/                 # Error handling, exec wrapper, prerequisites
```

## Design Principles

### All VM Commands via `limaShell`

Every command executed inside a VM goes through `limaShell(vmName, command, timeout?)`. This ensures consistent execution via `limactl shell -- sh -c`.

### Marker Files for Idempotency

Tool and framework installations use marker files at `/opt/boxer-venv/.boxer-installed-*` to track what's been installed. This makes `boxer_test_setup`, `boxer_lint`, etc. safe to call repeatedly.

### Parsers Never Throw

All output parsers (`parseLintianOutput`, `parseAutopkgtestOutput`, `parsePiupartsOutput`, etc.) return best-effort structured results with `rawOutput` included. They never throw exceptions.

### `try/catch` + `formatToolError`

Every tool handler wraps its logic in `try/catch` and uses `formatToolError()` to produce MCP-compatible error responses. `BoxerError` instances include a machine-readable `code` field.

### Zod Schemas

Every tool input is validated with a Zod schema exported alongside the handler function. The schema is used both for MCP registration (`.shape`) and runtime validation (`.parse()`).

### Hot vs Cold Configuration

VM configuration changes are classified:
- **Hot** (packages): applied live via `apt-get install/remove`
- **Cold** (distro, cpus, memory, disk): require VM destroy + recreate

## Session Recovery

On server startup, `recoverSessions()` scans `~/.boxer/sessions/`, cross-references running Lima VMs, and reconnects log streamers for any VMs that are still alive. This enables the server to restart without losing track of active VMs.

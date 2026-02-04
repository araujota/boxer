---
title: Installation & Setup
description: How to install and configure Boxer for Claude Code
order: 1
---

# Installation & Setup

## System Requirements

| Requirement | Version | Notes |
|------------|---------|-------|
| **macOS** | 12+ | Lima runs on macOS via QEMU |
| **Node.js** | 18+ | Runtime for the MCP server |
| **Lima** | 1.0+ | Lightweight VM manager |
| **tmux** | 3.0+ | Terminal multiplexer for VM consoles |
| **Claude Code** | Latest | Anthropic's CLI for Claude |

## Installing Dependencies

```bash
# Install Lima and tmux via Homebrew
brew install lima tmux

# Verify installations
limactl --version
tmux -V
node --version
```

## Building Boxer

```bash
git clone https://github.com/your-org/boxer.git
cd boxer
npm install
npm run build
```

The build produces compiled JavaScript in `dist/`. The MCP server entry point is `dist/server.js`.

## Registering with Claude Code

Boxer uses `.claude-plugin/plugin.json` to auto-register when the project directory is in Claude Code's scope. For manual registration, add this to your Claude Code MCP config:

```json
{
  "mcpServers": {
    "boxer": {
      "command": "node",
      "args": ["/absolute/path/to/boxer/dist/server.js"]
    }
  }
}
```

## Verifying the Installation

After starting Claude Code with Boxer registered, you should be able to:

1. List available images: `boxer_list_images()`
2. Check prerequisites are met (limactl and tmux found)
3. See all 23 tools, 6 resources, and 7 prompts available

## Data Directories

Boxer stores persistent data under `~/.boxer/`:

| Path | Purpose |
|------|---------|
| `~/.boxer/configs/` | VM configuration JSON files |
| `~/.boxer/sessions/` | Session persistence for server restart recovery |
| `~/.boxer/checkpoints/{vm}/` | Package state checkpoint snapshots |

These directories are created automatically on first use.

## Supported Distributions

| Distribution | Version | Codename | Architectures |
|-------------|---------|----------|---------------|
| Debian | 12 | bookworm | x86_64, aarch64 |
| Debian | 13 | trixie | x86_64, aarch64 |
| Ubuntu | 22.04 | jammy | x86_64, aarch64 |
| Ubuntu | 24.04 | noble | x86_64, aarch64 |

Custom images can be used via the `customImageUrl` parameter on `boxer_create`.

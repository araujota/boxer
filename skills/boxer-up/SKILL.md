---
name: boxer-up
description: Create, start, and optionally watch a Lima VM for .deb package testing
user_invocable: true
arguments:
  - name: args
    description: "[name] [--distro debian|ubuntu] [--version 12|13|22.04|24.04] [--watch-dir /path/to/debs] [--packages pkg1,pkg2]"
    required: false
---

# /boxer-up

Spin up a Lima VM for testing .deb packages. This orchestrates `boxer_create`, `boxer_start`, and optionally `boxer_watch`.

## Usage

Parse the arguments provided. Defaults:
- **name**: "boxer-test"
- **distro**: "debian"
- **version**: "12"

## Steps

1. Call `boxer_create` with the parsed name, distro, version, and any extra packages.
2. Call `boxer_start` with the VM name.
3. If `--watch-dir` was provided, call `boxer_watch` with the VM name and watch directory.
4. Call `boxer_status` to show the final state.

Tell the user they can attach to the VM console with:
```
tmux attach -t boxer-<name>
```

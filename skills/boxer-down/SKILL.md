---
name: boxer-down
description: Stop and optionally destroy a Lima VM
user_invocable: true
arguments:
  - name: args
    description: "[name] [--destroy]"
    required: false
---

# /boxer-down

Tear down a Lima VM. This orchestrates `boxer_stop` and optionally `boxer_destroy`.

## Usage

Parse the arguments provided. Defaults:
- **name**: "boxer-test"

## Steps

1. Call `boxer_stop` with the VM name.
2. If `--destroy` was provided, call `boxer_destroy` with the VM name and `force: true`.
3. Call `boxer_status` to confirm the VM is gone or stopped.

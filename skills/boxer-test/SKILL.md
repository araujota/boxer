---
name: boxer-test
description: Set up test frameworks and run tests in a boxer VM
user_invocable: true
arguments:
  - name: args
    description: "[vm-name] [--framework testinfra|beakerlib|molecule] [--test-path path] [--setup-only]"
    required: false
---

# /boxer-test

Orchestrates `boxer_test_setup` and `boxer_test` to install frameworks and run tests inside a boxer VM.

## Usage

Parse the arguments provided. Defaults:
- **vm-name**: "boxer-test"
- **framework**: "testinfra"
- **test-path**: required unless `--setup-only`

## Steps

1. Call `boxer_test_setup` with the VM name and requested framework.
2. If `--setup-only` was provided, stop here and report what was installed.
3. If `--framework molecule` and no `molecule/` directory exists in the project, call `boxer_test_init` to scaffold the molecule project.
4. Call `boxer_test` with the VM name, framework, and test path.
5. Report the structured test results to the user.

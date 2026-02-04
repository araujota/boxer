---
title: Skills
description: Slash commands that orchestrate multi-tool workflows
order: 32
---

# Skills

Skills are slash commands available in Claude Code that orchestrate multiple boxer tools into complete workflows. They parse arguments, make tool calls in sequence, and present formatted results.

## /boxer-up

**Create, start, and optionally watch a VM.**

```
/boxer-up [name] [--distro debian|ubuntu] [--version 12|13|22.04|24.04]
          [--watch-dir /path/to/debs] [--packages pkg1,pkg2]
```

| Step | Tool Call |
|------|----------|
| 1 | `boxer_create` with parsed name, distro, version, packages |
| 2 | `boxer_start` |
| 3 | `boxer_watch` (if --watch-dir provided) |
| 4 | `boxer_status` to show final state |

**Defaults**: name=boxer-test, distro=debian, version=12

## /boxer-down

**Stop or destroy a VM with full cleanup.**

```
/boxer-down [name] [--destroy]
```

Calls `boxer_stop` or `boxer_destroy` depending on flags.

## /boxer-test

**Install test frameworks and run tests.**

```
/boxer-test [vm-name] [--framework testinfra|beakerlib|molecule]
            [--test-path path] [--setup-only]
```

| Step | Tool Call |
|------|----------|
| 1 | `boxer_test_setup` with framework |
| 2 | `boxer_test_init` (molecule only, if no scaffold exists) |
| 3 | `boxer_test` with framework and test path |
| 4 | Report structured results |

**Defaults**: vm-name=boxer-test, framework=testinfra

## /boxer-qa

**Run a QA pipeline: lintian, autopkgtest, piuparts.**

```
/boxer-qa [vm-name] [--changes path] [--deb path]
          [--piuparts] [--distro bookworm]
```

| Step | Tool Call |
|------|----------|
| 1 | Find .changes/.deb if not specified |
| 2 | `boxer_lint` on .changes |
| 3 | `boxer_autopkgtest` on .changes (if debian/tests/control exists) |
| 4 | `boxer_piuparts` on .deb (if --piuparts flag) |
| 5 | Summary table |

**Output**: Results table showing pass/fail for each check with details.

## /boxer-release

**Prepare a package for upload with full pre-upload checks.**

```
/boxer-release [vm-name] [--project-dir /path]
               [--target unstable|experimental|backports]
```

| Step | Tool Call |
|------|----------|
| 1 | `boxer_detect` |
| 2 | Check/finalize changelog via `boxer_changelog` |
| 3 | Standards-Version check |
| 4 | Clean build via `boxer_run_command` |
| 5 | `boxer_lint` (block on E: errors) |
| 6 | `boxer_autopkgtest` |
| 7 | Copyright check |
| 8 | Readiness checklist with dput command |

## /boxer-matrix

**Build and test across multiple distributions.**

```
/boxer-matrix [--project-dir /path]
              [--distros debian:12,debian:13,ubuntu:24.04]
```

| Step | Tool Call |
|------|----------|
| 1 | Parse distro list |
| 2 | `boxer_detect` |
| 3 | `boxer_matrix` or per-target: create, build, lint, test |
| 4 | Results comparison table |
| 5 | Offer cleanup |

**Defaults**: distros=debian:12,debian:13

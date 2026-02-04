---
title: Resources & Prompts
description: MCP resources (reference docs) and prompts (workflow templates)
order: 31
---

# Resources & Prompts

## MCP Resources

Resources are reference documents that Claude can read during conversations. They provide context without consuming tool calls.

### Static Resources

| URI | Name | Content |
|-----|------|---------|
| `boxer://reference/debian-packaging` | Debian Packaging Ref | Control fields, rules patterns, changelog format, version schemes, lintian tags, DEP-5 copyright template |
| `boxer://reference/boxer-workflows` | Boxer Workflows | Tool inventory table, workflow guides (new package, upstream, backport, NMU, QA), smart sync details, distro list |
| `boxer://reference/test-writing` | Test Writing Guide | Testinfra full example + module reference, BeakerLib full example + function reference, autopkgtest/DEP-8 guide, Molecule setup |
| `boxer://reference/control-templates` | Control Templates | Complete `debian/control` templates for: CLI tool, daemon/service, shared library (lib + dev), Python package, metapackage, config-only |
| `boxer://reference/common-errors` | Common Errors | Error-to-solution mapping for: Boxer error codes, dpkg-buildpackage errors, APT/dpkg errors, lintian errors |

### Dynamic Resource

| URI Template | Content |
|-------------|---------|
| `boxer:///{vmName}/state` | Live VM state: Lima instance status, config, runtime state (watchers, sync count, last result), project profile, recent packages, disk usage |

The dynamic resource queries running VMs via `limaList()` for the `list` callback, providing auto-discovery.

## MCP Prompts

Prompts are pre-built workflow templates that provide Claude with structured instructions for common tasks.

### package-from-scratch

Create a new Debian package from upstream source.

| Argument | Type | Description |
|----------|------|-------------|
| `sourceUrl` | string | URL to upstream tarball or git repo |
| `packageName` | string | Desired source package name |
| `packageType` | enum | `cli`, `daemon`, `library`, `python`, `config` |
| `distro` | string | Target distribution |
| `distroVersion` | string | Target version |

### new-upstream-release

Update to a new upstream version.

| Argument | Type | Description |
|----------|------|-------------|
| `projectDir` | string | Project directory |
| `newVersion` | string | New upstream version |
| `vmName` | string | VM name |

### full-qa-pipeline

Comprehensive QA: lintian, autopkgtest, piuparts, copyright, services.

| Argument | Type | Description |
|----------|------|-------------|
| `vmName` | string | VM name |
| `changesFile` | string | Path to .changes |
| `debFile` | string | Path to .deb |
| `runPiuparts` | enum | `yes` or `no` |
| `targetDistro` | string | Lintian profile target |

### debug-build-failure

Diagnose and fix build failures.

| Argument | Type | Description |
|----------|------|-------------|
| `vmName` | string | VM name |
| `projectDir` | string | Project directory |
| `buildOutput` | string | Previous build output |

### prepare-upload

Pre-upload checklist for Debian archive.

| Argument | Type | Description |
|----------|------|-------------|
| `vmName` | string | VM name |
| `projectDir` | string | Project directory |
| `target` | enum | `unstable`, `experimental`, `backports` |

### backport

Backport to an older distribution.

| Argument | Type | Description |
|----------|------|-------------|
| `projectDir` | string | Project directory |
| `targetDistro` | string | Target distribution |
| `targetVersion` | string | Target version |
| `targetCodename` | string | Target codename |
| `sourceVersion` | string | Source version |

### fix-lintian

Systematically fix lintian issues.

| Argument | Type | Description |
|----------|------|-------------|
| `vmName` | string | VM name |
| `projectDir` | string | Project directory |
| `lintianOutput` | string | Previous lintian output |

---
title: QA & Packaging Tools
description: Lintian, autopkgtest, changelogs, piuparts, and repository management
order: 12
---

# QA & Packaging Tools

## boxer_lint

Run lintian on `.deb` or `.changes` files with structured, severity-grouped output.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `name` | string | — | VM name |
| `targetFile` | string | — | Path to .deb or .changes inside VM |
| `profile` | string | — | Lintian profile |
| `suppressTags` | string[] | — | Tags to suppress |
| `includePedantic` | boolean | `false` | Include pedantic/experimental tags |
| `autoInstall` | boolean | `true` | Auto-install lintian if missing |
| `timeout` | number | `300000` | Timeout in ms |

### Output Format

Results are grouped by severity: **Error** > **Warning** > **Info** > **Pedantic**. Each tag includes the tag name, affected package, extra context, and inline description (from lintian's `-i` flag).

### Error Codes

| Code | Condition |
|------|-----------|
| `LINTIAN_NOT_INSTALLED` | Lintian not found, autoInstall=false |
| `LINTIAN_INSTALL_FAILED` | apt-get install lintian failed |
| `LINTIAN_EXECUTION_ERROR` | Lintian internal error (exit code 2) |

## boxer_autopkgtest

Run DEP-8 autopkgtest with per-test pass/fail results.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `name` | string | — | VM name |
| `targetFile` | string | — | Path to .changes or .dsc inside VM |
| `testbed` | string | `"null"` | Testbed type (`null` or `schroot`) |
| `testNames` | string[] | — | Specific tests to run |
| `autoInstall` | boolean | `true` | Auto-install autopkgtest |
| `timeout` | number | `600000` | Timeout in ms |

### Exit Code Meaning

| Code | Meaning |
|------|---------|
| 0 | All tests passed |
| 2 | At least one test failed |
| 4 | No tests defined |
| 8 | Testbed failure |
| 16 | Internal error |

## boxer_changelog

Manage `debian/changelog` via `dch` with full action support.

| Parameter | Type | Description |
|-----------|------|-------------|
| `name` | string | VM name |
| `projectDir` | string | Project directory |
| `action` | enum | `new-version`, `append`, `nmu`, `backport`, `finalize` |
| `message` | string | Changelog entry text (required for mutating actions) |
| `version` | string | Specific version for new-version |
| `distribution` | string | Target distribution |
| `urgency` | enum | `low`, `medium`, `high`, `critical`, `emergency` |
| `maintainer` | string | Override: `"Name <email>"` |
| `autoInstall` | boolean | Auto-install devscripts |

### Actions

| Action | dch Flag | Use Case |
|--------|----------|----------|
| `new-version` | `--increment` or `--newversion` | Regular version bump |
| `append` | `--append` | Add entry to current block |
| `nmu` | `--nmu` | Non-maintainer upload (1.0-1.1) |
| `backport` | `--bpo` | Backport version (~bpoNN+1) |
| `finalize` | `--release` | Change UNRELEASED to target |

## boxer_piuparts

Test the complete install/upgrade/purge lifecycle.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `name` | string | — | VM name |
| `debPath` | string | — | Path to .deb inside VM |
| `existingChroot` | string | `/` | Chroot path |
| `timeout` | number | `600000` | Timeout in ms |
| `extraArgs` | string[] | — | Additional piuparts flags |

Returns phase-by-phase results (install, upgrade, purge) with warnings and errors.

## boxer_repo

Manage apt sources, PPAs, and GPG keys.

| Parameter | Type | Description |
|-----------|------|-------------|
| `name` | string | VM name |
| `action` | enum | `add-ppa`, `add-source`, `add-key`, `list`, `remove` |
| `ppa` | string | PPA name (e.g., `ppa:user/repo`) |
| `sourceSpec` | string | APT source line |
| `sourceName` | string | Source file name (without `.list`) |
| `keyUrl` | string | GPG key URL |
| `keyId` | string | GPG key ID for keyserver |

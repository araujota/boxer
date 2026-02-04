---
title: "Workflow: Backport"
description: Backport a package to an older distribution
order: 22
---

# Workflow: Backport

Rebuild a package for an older distribution, adjusting the version scheme and checking dependency availability.

## Overview

<div class="flow">
  <span class="flow-step">Create target VM</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">dch --bpo</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Check deps</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Build</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Install</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Test</span>
</div>

## Steps

### 1. Create Target VM

```
boxer_create(
  name="backport-bookworm",
  distro="debian",
  version="12",
  packages=[{name: "build-essential"}, {name: "devscripts"}, {name: "lintian"}]
)
boxer_start(name="backport-bookworm")
```

### 2. Update Version for Backport

```
boxer_changelog(
  name="backport-bookworm",
  projectDir="/path/to/package",
  action="backport",
  message="Rebuild for bookworm",
  distribution="bookworm-backports"
)
```

This changes the version from e.g. `1.0-1` to `1.0-1~bpo12+1`.

### 3. Check Build Dependencies

```
boxer_run_command(
  name="backport-bookworm",
  command="cd /path/to/package && dpkg-checkbuilddeps 2>&1"
)
```

If dependencies are unmet, you may need to:
- Lower version requirements in `Build-Depends`
- Backport dependencies first
- Remove optional build-deps

### 4. Build

```
boxer_run_command(
  name="backport-bookworm",
  command="cd /path/to/package && sudo apt-get build-dep -y . && dpkg-buildpackage -us -uc",
  timeout=600000
)
```

### 5. Test

```
boxer_install_package(name="backport-bookworm", debPath="../package_*.deb")
boxer_lint(name="backport-bookworm", targetFile="../package_*.changes")
boxer_autopkgtest(name="backport-bookworm", targetFile="../package_*.changes")
```

## Version Scheme

| Original | Backport to | Result |
|----------|-------------|--------|
| 1.0-1 | bookworm (12) | 1.0-1~bpo12+1 |
| 2.0-1 | jammy (22.04) | 2.0-1~bpo2204+1 |
| 1.0-1~bpo12+1 | (second revision) | 1.0-1~bpo12+2 |

The `~` ensures the backport version is always lower than the original, so upgrades to the target suite work correctly.

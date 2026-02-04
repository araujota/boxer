---
title: "Workflow: QA Pipeline"
description: Full quality assurance pipeline for built packages
order: 23
---

# Workflow: QA Pipeline

Run a comprehensive quality assurance pipeline on a built Debian package.

## Overview

<div class="flow">
  <span class="flow-step">Lintian</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Autopkgtest</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Piuparts</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Copyright</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Service check</span>
  <span class="flow-arrow">&rarr;</span>
  <span class="flow-step">Summary</span>
</div>

## Using the Skill

The easiest way to run a QA pipeline:

```
/boxer-qa my-vm --changes ../mypackage_1.0_amd64.changes --piuparts
```

## Manual Pipeline

### 1. Lintian

```
boxer_lint(
  name="qa-vm",
  targetFile="../mypackage_1.0-1_amd64.changes",
  includePedantic=true
)
```

**Blocking criteria**: Any `E:` (error) tag must be fixed before upload.

### 2. Autopkgtest (DEP-8)

```
boxer_autopkgtest(
  name="qa-vm",
  targetFile="../mypackage_1.0-1_amd64.changes"
)
```

Requires `debian/tests/control` in the source package. Skip with a note if not present.

### 3. Piuparts

```
boxer_piuparts(
  name="qa-vm",
  debPath="../mypackage_1.0-1_amd64.deb"
)
```

Tests the complete install/purge lifecycle. Catches:
- Files left behind after purge
- Broken maintainer scripts
- Missing dependencies
- Configuration file handling issues

### 4. Copyright Check

```
boxer_run_command(
  name="qa-vm",
  command="cd /path/to/source && licensecheck -r --copyright . 2>/dev/null | head -30"
)
```

Verify `debian/copyright` covers all files in the source.

### 5. Service Integration

If the package provides a systemd service:

```
boxer_run_command(
  name="qa-vm",
  command="systemctl status myservice && journalctl -u myservice --no-pager -n 20"
)
```

### 6. Multi-Distro (Optional)

```
boxer_matrix(
  targets=[{distro:"debian",version:"12"}, {distro:"debian",version:"13"}],
  testCommand="cd /path && dpkg-buildpackage -us -uc && lintian ../*.changes",
  setupCommand="apt-get update && apt-get build-dep -y /path"
)
```

## Summary Table

After running the pipeline, produce a summary:

| Check | Status | Details |
|-------|--------|---------|
| Lintian | PASS/FAIL | N errors, M warnings |
| Autopkgtest | PASS/FAIL/SKIP | N/M tests passed |
| Piuparts | PASS/FAIL/SKIP | Phase results |
| Copyright | OK/Issues | Missing files |
| Service | OK/N/A | Running/Enabled status |

## Using the MCP Prompt

```
Prompt: full-qa-pipeline
Args:
  vmName: "qa-vm"
  changesFile: "../mypackage_1.0-1_amd64.changes"
  debFile: "../mypackage_1.0-1_amd64.deb"
  runPiuparts: "yes"
```

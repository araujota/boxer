---
name: boxer-qa
description: Run a QA pipeline (lintian, autopkgtest, piuparts) on a built Debian package
user_invocable: true
arguments:
  - name: args
    description: "[vm-name] [--changes path] [--deb path] [--piuparts] [--distro bookworm]"
    required: false
---

# /boxer-qa

Orchestrate a QA pipeline on a built Debian package: lintian, autopkgtest, and optionally piuparts.

## Usage

Parse the arguments provided. Defaults:
- **vm-name**: "boxer-test"
- **changes**: find most recent .changes file if not specified
- **deb**: find most recent .deb file if not specified
- **piuparts**: disabled unless --piuparts flag is present
- **distro**: no specific lintian profile

## Steps

1. If --changes or --deb are not specified, use `boxer_run_command` to find the most recent .changes and .deb files:
   ```
   boxer_run_command(name=vm, command="ls -t /home/*/*.changes 2>/dev/null | head -1")
   boxer_run_command(name=vm, command="ls -t /home/*/*.deb 2>/dev/null | head -1")
   ```

2. **Lintian**: Run lintian on the .changes file:
   ```
   boxer_lint(name=vm, targetFile=changesPath, includePedantic=true)
   ```

3. **Autopkgtest**: Check if debian/tests/control exists, then run:
   ```
   boxer_autopkgtest(name=vm, targetFile=changesPath)
   ```
   Skip with a note if no debian/tests/control found.

4. **Piuparts** (if --piuparts): Run install/purge lifecycle test:
   ```
   boxer_piuparts(name=vm, debPath=debPath)
   ```

5. **Summary**: Present results as a table:
   | Check | Status | Details |
   |-------|--------|---------|
   | Lintian | PASS/FAIL | N errors, M warnings |
   | Autopkgtest | PASS/FAIL/SKIP | N tests passed |
   | Piuparts | PASS/FAIL/SKIP | Phase results |

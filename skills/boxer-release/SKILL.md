---
name: boxer-release
description: Prepare a Debian package for release with full pre-upload checks
user_invocable: true
arguments:
  - name: args
    description: "[vm-name] [--project-dir /path] [--target unstable|experimental|backports]"
    required: false
---

# /boxer-release

Orchestrate the release preparation process: finalize changelog, clean build, lintian, tests, copyright check, and produce a readiness checklist.

## Usage

Parse the arguments provided. Defaults:
- **vm-name**: "boxer-test"
- **project-dir**: detect from context or ask
- **target**: "unstable"

## Steps

1. **Detect project**:
   ```
   boxer_detect(projectDir=projectDir)
   ```

2. **Check changelog state**:
   ```
   boxer_run_command(name=vm, command="head -5 projectDir/debian/changelog")
   ```
   If UNRELEASED, finalize:
   ```
   boxer_changelog(name=vm, projectDir=projectDir, action="finalize", distribution=target)
   ```

3. **Standards-Version check**:
   ```
   boxer_run_command(name=vm, command="grep Standards-Version projectDir/debian/control")
   ```

4. **Clean build**:
   ```
   boxer_run_command(name=vm, command="cd projectDir && debian/rules clean && dpkg-buildpackage -us -uc", timeout=600000)
   ```

5. **Lintian** (block on E:):
   ```
   boxer_lint(name=vm, targetFile=changesFile, includePedantic=true)
   ```
   If any E: errors exist, stop and report them as blockers.

6. **Tests**:
   ```
   boxer_autopkgtest(name=vm, targetFile=changesFile)
   ```

7. **Copyright check**:
   ```
   boxer_run_command(name=vm, command="cd projectDir && licensecheck -r --copyright . 2>/dev/null | head -30")
   ```

8. **Readiness checklist**:
   | Item | Status |
   |------|--------|
   | Changelog finalized | |
   | Distribution = target | |
   | Standards-Version current | |
   | Clean build | |
   | Lintian: 0 errors | |
   | Tests: passing | |
   | Copyright: complete | |

   Include the dput command for uploading.

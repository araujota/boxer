---
name: boxer-matrix
description: Build and test a package across multiple distributions
user_invocable: true
arguments:
  - name: args
    description: "[--project-dir /path] [--distros debian:12,debian:13,ubuntu:24.04]"
    required: false
---

# /boxer-matrix

Build and test a Debian package across multiple distribution targets.

## Usage

Parse the arguments provided. Defaults:
- **project-dir**: detect from context or ask
- **distros**: "debian:12,debian:13" (comma-separated distro:version pairs)

## Steps

1. **Parse distro list**: Split the --distros value into target objects:
   ```
   targets = [{distro: "debian", version: "12"}, {distro: "debian", version: "13"}]
   ```

2. **Detect project**:
   ```
   boxer_detect(projectDir=projectDir)
   ```

3. **For each target**, use boxer_matrix or manual steps:
   ```
   boxer_matrix(
     targets=targets,
     testCommand="cd /path && dpkg-buildpackage -us -uc && lintian ../*.changes",
     setupCommand="apt-get update -qq && apt-get build-dep -y /path",
     cleanup=true
   )
   ```

   Alternatively, for more control, for each target:
   a. Create VM: `boxer_create(name=matrix-distro-version, distro=distro, version=version)`
   b. Start VM: `boxer_start(name=name)`
   c. Build: Install build-deps, run dpkg-buildpackage
   d. Install: `boxer_install_package`
   e. Lint: `boxer_lint`
   f. Test: `boxer_autopkgtest` if debian/tests/control exists
   g. Clean up: `boxer_destroy`

4. **Matrix result table**:
   | Distro | Version | Build | Lint | Test |
   |--------|---------|-------|------|------|
   | debian | 12 | PASS | PASS | PASS |
   | debian | 13 | PASS | PASS | FAIL |
   | ubuntu | 24.04 | FAIL | - | - |

5. **Offer cleanup**: Ask if the user wants to destroy remaining VMs.

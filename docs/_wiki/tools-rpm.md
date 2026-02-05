# RPM Tools Reference

This document covers Boxer tools specific to RPM package development.

## boxer_rpmlint

Run rpmlint on a .rpm or .spec file to check for packaging issues.

### Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| name | string | Yes | - | VM name |
| targetFile | string | Yes | - | Path to .rpm or .spec file |
| strict | boolean | No | false | Treat warnings as errors |
| config | string | No | - | Custom rpmlint config file |
| autoInstall | boolean | No | true | Auto-install rpmlint if missing |
| timeout | number | No | 300000 | Timeout in milliseconds |

### Example

```
boxer_rpmlint(
  name="fedora-build",
  targetFile="~/rpmbuild/RPMS/x86_64/myapp-1.0-1.fc40.x86_64.rpm",
  strict=true
)
```

### Output

Returns structured results with:
- **passed**: Whether the lint check passed
- **errors**: List of error issues with codes and messages
- **warnings**: List of warning issues
- **summary**: Count of errors and warnings
- **rawOutput**: Full rpmlint output

## boxer_rpm_changelog

Manage RPM spec file changelogs using rpmdev-bumpspec.

### Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| name | string | Yes | - | VM name |
| specFile | string | Yes | - | Path to .spec file |
| action | enum | Yes | - | "bump" or "append" |
| message | string | Yes | - | Changelog message |
| bumpType | enum | No | "release" | "version" or "release" |
| newVersion | string | No | - | Specific new version (for version bump) |
| author | string | No | - | Author override |
| timeout | number | No | 60000 | Timeout in milliseconds |

### Actions

#### bump
Increments the version or release number and adds a changelog entry.

```
boxer_rpm_changelog(
  name="fedora-build",
  specFile="~/rpmbuild/SPECS/myapp.spec",
  action="bump",
  message="Update to version 1.1.0",
  bumpType="version",
  newVersion="1.1.0"
)
```

#### append
Adds a changelog entry to the current version without incrementing.

```
boxer_rpm_changelog(
  name="fedora-build",
  specFile="~/rpmbuild/SPECS/myapp.spec",
  action="append",
  message="Fix bug in configuration parsing"
)
```

## boxer_init_package (RPM mode)

Scaffold a new RPM package with spec file and directory structure.

### Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| name | string | Yes | - | VM name |
| projectDir | string | Yes | - | Project directory |
| packageName | string | Yes | - | Package name |
| packageType | enum | Yes | - | "cli", "daemon", "library", or "python" |
| packageFormat | enum | Yes | - | Must be "rpm" |
| version | string | No | "1.0.0" | Initial version |
| maintainer | string | No | - | Maintainer name and email |
| license | string | No | "MIT" | License type |
| summary | string | No | - | Package summary |

### Example

```
boxer_init_package(
  name="fedora-build",
  projectDir="/home/user/myapp",
  packageName="myapp",
  packageType="daemon",
  packageFormat="rpm",
  version="1.0.0",
  maintainer="John Doe <john@example.com>",
  license="Apache-2.0",
  summary="My application daemon"
)
```

### Output

Creates:
- `myapp.spec` - Spec file with appropriate template
- `SOURCES/` - Directory for source files
- `SOURCES/myapp.service` - Systemd unit (for daemon type)

## boxer_pkg_lint (RPM mode)

Unified linting that auto-detects package type.

```
boxer_pkg_lint(
  name="fedora-build",
  targetFile="~/rpmbuild/RPMS/x86_64/myapp-1.0-1.fc40.x86_64.rpm"
)
```

Automatically delegates to rpmlint for .rpm and .spec files.

## boxer_repo (RPM mode)

Manage DNF/YUM repositories.

### RPM-Specific Actions

#### add-copr
Enable a Fedora COPR repository.

```
boxer_repo(
  name="fedora-build",
  action="add-copr",
  copr="user/project"
)
```

#### enable-repo / disable-repo
Enable or disable an existing repository.

```
boxer_repo(
  name="fedora-build",
  action="enable-repo",
  repoId="fedora-updates-testing"
)
```

#### add-source (YUM repo)
Add a custom YUM repository.

```
boxer_repo(
  name="centos-build",
  action="add-source",
  sourceName="myrepo",
  sourceSpec="https://example.com/repo/el9/x86_64/"
)
```

#### list
List all configured repositories.

```
boxer_repo(
  name="fedora-build",
  action="list"
)
```

## boxer_install_package (RPM mode)

Install .rpm files with automatic dependency resolution.

```
boxer_install_package(
  name="fedora-build",
  debPath="~/rpmbuild/RPMS/x86_64/myapp-1.0-1.fc40.x86_64.rpm"
)
```

Uses `dnf install` for dependency resolution, falls back to `rpm -Uvh`.

## Common Workflows

### Building a New RPM

1. Create VM:
   ```
   boxer_create(name="rpm-dev", distro="fedora", version="40",
                packages=[{name:"rpm-build"},{name:"rpmdevtools"},{name:"rpmlint"}])
   boxer_start(name="rpm-dev")
   ```

2. Set up rpmbuild tree:
   ```
   boxer_run_command(name="rpm-dev", command="rpmdev-setuptree")
   ```

3. Scaffold package:
   ```
   boxer_init_package(name="rpm-dev", projectDir="~/rpmbuild/SPECS",
                      packageName="myapp", packageType="cli", packageFormat="rpm")
   ```

4. Download source:
   ```
   boxer_run_command(name="rpm-dev",
                     command="cd ~/rpmbuild/SOURCES && curl -LO https://example.com/myapp-1.0.tar.gz")
   ```

5. Build dependencies:
   ```
   boxer_run_command(name="rpm-dev",
                     command="sudo dnf builddep -y ~/rpmbuild/SPECS/myapp.spec")
   ```

6. Build:
   ```
   boxer_run_command(name="rpm-dev",
                     command="rpmbuild -ba ~/rpmbuild/SPECS/myapp.spec")
   ```

7. Lint:
   ```
   boxer_rpmlint(name="rpm-dev",
                 targetFile="~/rpmbuild/RPMS/x86_64/myapp-1.0-1.fc40.x86_64.rpm")
   ```

8. Install and test:
   ```
   boxer_install_package(name="rpm-dev",
                         debPath="~/rpmbuild/RPMS/x86_64/myapp-1.0-1.fc40.x86_64.rpm")
   ```

### Smart Sync for RPM Projects

```
boxer_watch(name="rpm-dev", projectDir="/path/to/myapp")
```

Detects the .spec file, monitors for changes, and automatically:
- Rebuilds with rpmbuild
- Installs the new RPM
- Restarts services if needed

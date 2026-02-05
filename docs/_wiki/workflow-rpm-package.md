# RPM Package Development Workflow

This guide covers the complete workflow for developing RPM packages using Boxer.

## Prerequisites

Create a Fedora or RHEL-based VM with RPM build tools:

```
boxer_create(
  name="rpm-dev",
  distro="fedora",
  version="40",
  packages=[
    {name: "rpm-build"},
    {name: "rpmdevtools"},
    {name: "rpmlint"},
    {name: "mock"}
  ]
)

boxer_start(name="rpm-dev")
```

## Setting Up the Build Environment

### rpmbuild Directory Structure

```
boxer_run_command(name="rpm-dev", command="rpmdev-setuptree")
```

This creates:
```
~/rpmbuild/
├── BUILD/      # Extracted source during build
├── BUILDROOT/  # Fake root for %install
├── RPMS/       # Output binary RPMs
├── SOURCES/    # Source tarballs and patches
├── SPECS/      # Spec files
└── SRPMS/      # Output source RPMs
```

## Creating a New Package

### 1. Scaffold the Spec File

```
boxer_init_package(
  name="rpm-dev",
  projectDir="~/rpmbuild/SPECS",
  packageName="myapp",
  packageType="cli",      # or "daemon", "library", "python"
  packageFormat="rpm",
  version="1.0.0",
  maintainer="Your Name <you@example.com>",
  license="MIT"
)
```

### 2. Download Upstream Source

```
boxer_run_command(
  name="rpm-dev",
  command="cd ~/rpmbuild/SOURCES && curl -LO https://example.com/myapp-1.0.0.tar.gz"
)
```

### 3. Edit the Spec File

Key sections to customize:

```spec
# Match Source0 to your tarball name
Source0:        %{name}-%{version}.tar.gz

# Add build dependencies
BuildRequires:  gcc
BuildRequires:  make
BuildRequires:  pkgconfig(libfoo)

# Add runtime dependencies
Requires:       libfoo

# Configure %build section for your build system
%build
%configure
%make_build

# Configure %install section
%install
%make_install

# List all files to include
%files
%license LICENSE
%doc README.md
%{_bindir}/myapp
%{_mandir}/man1/myapp.1*
```

### 4. Install Build Dependencies

```
boxer_run_command(
  name="rpm-dev",
  command="sudo dnf builddep -y ~/rpmbuild/SPECS/myapp.spec"
)
```

### 5. Build the Package

```
boxer_run_command(
  name="rpm-dev",
  command="rpmbuild -ba ~/rpmbuild/SPECS/myapp.spec"
)
```

### 6. Run rpmlint

```
boxer_rpmlint(
  name="rpm-dev",
  targetFile="~/rpmbuild/RPMS/x86_64/myapp-1.0.0-1.fc40.x86_64.rpm"
)
```

### 7. Install and Test

```
boxer_install_package(
  name="rpm-dev",
  debPath="~/rpmbuild/RPMS/x86_64/myapp-1.0.0-1.fc40.x86_64.rpm"
)

boxer_run_command(name="rpm-dev", command="myapp --version")
```

## Smart Sync Development

For iterative development, use smart sync:

```
boxer_watch(name="rpm-dev", projectDir="/path/to/myapp-source")
```

On each file change:
1. Detects spec file changes → triggers rebuild
2. Runs rpmbuild automatically
3. Installs the new RPM
4. Restarts services if applicable

## Common Issues and Fixes

### "Installed but unpackaged files"

Files were installed to %{buildroot} but not listed in %files.

**Fix:** Add missing files to %files section:
```spec
%files
%{_bindir}/myapp
%{_libdir}/libmyapp.so*  # Add this
```

Or exclude them:
```spec
%exclude %{_datadir}/doc/%{name}/LICENSE
```

### "Bad source"

Source tarball not found in SOURCES/.

**Fix:** Ensure Source0 filename matches the actual file:
```spec
Source0:        myapp-%{version}.tar.gz
```
And download it:
```
cd ~/rpmbuild/SOURCES && curl -LO https://example.com/myapp-1.0.0.tar.gz
```

### "Failed build dependencies"

Missing build dependencies.

**Fix:** Run builddep:
```
sudo dnf builddep -y myapp.spec
```

Or add missing BuildRequires:
```spec
BuildRequires:  pkgconfig(missing-lib)
```

### Macro Not Defined

Error like `%{undefined_macro}`.

**Fix:** Check macro spelling or define it:
```spec
%global myvalue something
```

Common macros to check:
- `%{_bindir}` not `%{bindir}`
- `%{_libdir}` not `%{libdir}`
- `%{version}` requires Version: tag

## Version Bumping

### Bump Release

```
boxer_rpm_changelog(
  name="rpm-dev",
  specFile="~/rpmbuild/SPECS/myapp.spec",
  action="bump",
  bumpType="release",
  message="Fix bug in configuration"
)
```

### Bump Version

```
boxer_rpm_changelog(
  name="rpm-dev",
  specFile="~/rpmbuild/SPECS/myapp.spec",
  action="bump",
  bumpType="version",
  newVersion="1.1.0",
  message="Update to 1.1.0"
)
```

## Testing Across Distros

Test on multiple RPM distros:

```
boxer_matrix(
  targets=[
    {distro: "fedora", version: "40"},
    {distro: "fedora", version: "41"},
    {distro: "rocky", version: "9"},
    {distro: "almalinux", version: "9"}
  ],
  testCommand="rpm -qp --queryformat '%{NAME}-%{VERSION}-%{RELEASE}' /tmp/pkg/*.rpm && rpmlint /tmp/pkg/*.rpm",
  packagePath="~/rpmbuild/RPMS/x86_64/myapp-1.0.0-1.*.rpm"
)
```

## Using COPR for Testing

Enable a COPR repository for dependencies:

```
boxer_repo(
  name="rpm-dev",
  action="add-copr",
  copr="someuser/someproject"
)
```

## Building with Mock

For clean builds in an isolated environment:

```
boxer_run_command(
  name="rpm-dev",
  command="mock -r fedora-40-x86_64 ~/rpmbuild/SRPMS/myapp-1.0.0-1.fc40.src.rpm",
  timeout=600000
)
```

## Daemon/Service Packages

For packages with systemd services:

### 1. Create the Service File

```ini
# myapp.service
[Unit]
Description=My Application Service
After=network.target

[Service]
Type=simple
ExecStart=/usr/bin/myapp --daemon
Restart=on-failure
User=myapp
Group=myapp

[Install]
WantedBy=multi-user.target
```

### 2. Add to Spec File

```spec
BuildRequires:  systemd-rpm-macros

Source1:        %{name}.service

%install
install -D -m 644 %{SOURCE1} %{buildroot}%{_unitdir}/%{name}.service

%post
%systemd_post %{name}.service

%preun
%systemd_preun %{name}.service

%postun
%systemd_postun_with_restart %{name}.service

%files
%{_unitdir}/%{name}.service
```

### 3. Test Service

```
boxer_run_command(name="rpm-dev", command="sudo systemctl start myapp")
boxer_run_command(name="rpm-dev", command="sudo systemctl status myapp")
boxer_logs(name="rpm-dev", source="journal", unit="myapp")
```

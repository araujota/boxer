export const RPM_PACKAGING_REFERENCE = `# RPM Packaging Reference

## Spec File Structure

\`\`\`spec
# Header Section
Name:           package-name
Version:        1.0.0
Release:        1%{?dist}
Summary:        Short description
License:        MIT
URL:            https://example.com
Source0:        %{name}-%{version}.tar.gz

BuildRequires:  gcc
BuildRequires:  make
Requires:       runtime-dependency

%description
Long description of the package.

# Prep Section - Extract and prepare sources
%prep
%autosetup

# Build Section - Compile the software
%build
%configure
%make_build

# Install Section - Install to buildroot
%install
%make_install

# Files Section - List files to include
%files
%license LICENSE
%doc README.md
%{_bindir}/*

# Changelog Section
%changelog
* Wed Jan 01 2025 Maintainer <email@example.com> - 1.0.0-1
- Initial package
\`\`\`

## Common RPM Macros

| Macro | Expands To | Description |
|-------|-----------|-------------|
| %{name} | Package name | From Name: tag |
| %{version} | Version number | From Version: tag |
| %{release} | Release number | From Release: tag |
| %{_bindir} | /usr/bin | Binary directory |
| %{_sbindir} | /usr/sbin | System binary directory |
| %{_libdir} | /usr/lib64 | Library directory (arch-specific) |
| %{_libexecdir} | /usr/libexec | Helper programs |
| %{_datadir} | /usr/share | Arch-independent data |
| %{_sysconfdir} | /etc | System configuration |
| %{_localstatedir} | /var | Variable data |
| %{_unitdir} | /usr/lib/systemd/system | Systemd unit files |
| %{_mandir} | /usr/share/man | Man pages |
| %{_docdir} | /usr/share/doc | Documentation |
| %{_includedir} | /usr/include | Header files |
| %{?dist} | .fc40, .el9, etc. | Distribution tag |
| %{_smp_mflags} | -j<n> | Parallel build flags |
| %{buildroot} | Build install root | For %install section |

## Build System Macros

### Autotools
\`\`\`spec
%build
%configure --enable-feature
%make_build

%install
%make_install
\`\`\`

### CMake
\`\`\`spec
BuildRequires:  cmake
BuildRequires:  gcc-c++

%build
%cmake
%cmake_build

%install
%cmake_install
\`\`\`

### Meson
\`\`\`spec
BuildRequires:  meson
BuildRequires:  gcc

%build
%meson
%meson_build

%install
%meson_install
\`\`\`

### Python
\`\`\`spec
BuildRequires:  python3-devel
BuildRequires:  python3-setuptools

%build
%py3_build

%install
%py3_install

%files
%{python3_sitelib}/*
\`\`\`

## Spec File Tags Reference

### Required Tags
| Tag | Description |
|-----|-------------|
| Name | Source package name |
| Version | Upstream version |
| Release | Package revision (usually 1%{?dist}) |
| Summary | One-line description |
| License | SPDX license identifier |

### Optional Tags
| Tag | Description |
|-----|-------------|
| URL | Upstream project URL |
| Source0-N | Source files |
| Patch0-N | Patch files |
| BuildRequires | Build-time dependencies |
| Requires | Runtime dependencies |
| Provides | Virtual packages provided |
| Conflicts | Conflicting packages |
| Obsoletes | Packages this replaces |
| BuildArch | noarch for architecture-independent |
| ExclusiveArch | Limit to specific architectures |

## Dependency Modifiers

\`\`\`spec
# Version constraints
Requires:       package >= 1.0
Requires:       package < 2.0
Requires:       package = 1.2.3

# Boolean dependencies (Fedora/RHEL 8+)
Requires:       (package1 or package2)
Requires:       (package1 if package2)

# Weak dependencies
Recommends:     optional-package
Suggests:       nice-to-have
Supplements:    reverse-recommends
Enhances:       reverse-suggests
\`\`\`

## Common rpmlint Checks

| Code | Severity | Description | Fix |
|------|----------|-------------|-----|
| no-documentation | W | No docs included | Add %doc |
| no-manual-page-for-binary | W | Binary without man page | Add man page |
| non-standard-dir-perm | W | Wrong directory permissions | Use %dir with correct mode |
| wrong-file-end-of-line-encoding | W | DOS line endings | Convert to Unix |
| hardcoded-library-path | W | Hardcoded /usr/lib | Use %{_libdir} |
| unversioned-explicit-provides | W | Provides without version | Add version |
| spelling-error | I | Typo in description | Fix spelling |

## Build Commands

### Build from spec file
\`\`\`bash
# Install build dependencies
sudo dnf builddep package.spec

# Build binary and source RPM
rpmbuild -ba package.spec

# Build binary RPM only
rpmbuild -bb package.spec

# Build source RPM only
rpmbuild -bs package.spec
\`\`\`

### Using mock (clean build environment)
\`\`\`bash
# Build in mock
mock -r fedora-40-x86_64 package.src.rpm

# Build with local repo
mock -r fedora-40-x86_64 --localrepo=/path/to/repo package.src.rpm
\`\`\`

### rpmbuild directory structure
\`\`\`
~/rpmbuild/
├── BUILD/      # Build tree (extracted sources)
├── BUILDROOT/  # Install root (fake filesystem)
├── RPMS/       # Built binary RPMs
├── SOURCES/    # Source tarballs and patches
├── SPECS/      # Spec files
└── SRPMS/      # Built source RPMs
\`\`\`

## Changelog Format

\`\`\`spec
%changelog
* Wed Jan 15 2025 Name <email@example.com> - 1.1.0-1
- Update to version 1.1.0
- Add new feature X

* Mon Jan 01 2025 Name <email@example.com> - 1.0.0-2
- Fix dependency issue

* Fri Dec 15 2024 Name <email@example.com> - 1.0.0-1
- Initial package
\`\`\`

### Changelog tools
\`\`\`bash
# Bump version and add changelog entry
rpmdev-bumpspec --comment="Update to 1.1.0" package.spec

# Set specific version
rpmdev-bumpspec --new=1.2.0 --comment="New version" package.spec
\`\`\`

## Systemd Integration

\`\`\`spec
BuildRequires:  systemd-rpm-macros

%install
install -D -m 644 %{name}.service %{buildroot}%{_unitdir}/%{name}.service

%post
%systemd_post %{name}.service

%preun
%systemd_preun %{name}.service

%postun
%systemd_postun_with_restart %{name}.service

%files
%{_unitdir}/%{name}.service
\`\`\`

## Scriptlets

\`\`\`spec
# Run before package is installed
%pre
getent group mygroup || groupadd -r mygroup
getent passwd myuser || useradd -r -g mygroup myuser

# Run after package is installed
%post
/sbin/ldconfig

# Run before package is uninstalled
%preun
# Stop service, cleanup

# Run after package is uninstalled
%postun
/sbin/ldconfig
\`\`\`
`;

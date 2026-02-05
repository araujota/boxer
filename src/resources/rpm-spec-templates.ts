export const RPM_SPEC_TEMPLATES = `# RPM Spec File Templates

## CLI Tool Template

\`\`\`spec
Name:           mytool
Version:        1.0.0
Release:        1%{?dist}
Summary:        A command-line tool for doing things

License:        MIT
URL:            https://github.com/example/mytool
Source0:        %{name}-%{version}.tar.gz

BuildRequires:  gcc
BuildRequires:  make

%description
mytool is a command-line utility that helps you do things
efficiently from the terminal.

%prep
%autosetup

%build
%configure
%make_build

%install
%make_install
install -D -m 644 doc/mytool.1 %{buildroot}%{_mandir}/man1/mytool.1

%files
%license LICENSE
%doc README.md
%{_bindir}/mytool
%{_mandir}/man1/mytool.1*

%changelog
* Wed Jan 01 2025 Maintainer <email@example.com> - 1.0.0-1
- Initial package
\`\`\`

---

## Daemon/Service Template

\`\`\`spec
Name:           mydaemon
Version:        1.0.0
Release:        1%{?dist}
Summary:        A background service for handling requests

License:        Apache-2.0
URL:            https://github.com/example/mydaemon
Source0:        %{name}-%{version}.tar.gz
Source1:        %{name}.service
Source2:        %{name}.sysconfig

BuildRequires:  gcc
BuildRequires:  make
BuildRequires:  systemd-rpm-macros

Requires:       openssl
Requires(pre):  shadow-utils

%description
mydaemon is a background service that handles incoming requests
and processes them asynchronously.

%prep
%autosetup

%build
%configure
%make_build

%install
%make_install

# Install systemd unit file
install -D -m 644 %{SOURCE1} %{buildroot}%{_unitdir}/%{name}.service

# Install sysconfig file
install -D -m 640 %{SOURCE2} %{buildroot}%{_sysconfdir}/sysconfig/%{name}

# Create directories
install -d -m 750 %{buildroot}%{_localstatedir}/lib/%{name}
install -d -m 750 %{buildroot}%{_localstatedir}/log/%{name}

%pre
getent group %{name} >/dev/null || groupadd -r %{name}
getent passwd %{name} >/dev/null || \\
    useradd -r -g %{name} -d %{_localstatedir}/lib/%{name} \\
    -s /sbin/nologin -c "%{name} service account" %{name}
exit 0

%post
%systemd_post %{name}.service

%preun
%systemd_preun %{name}.service

%postun
%systemd_postun_with_restart %{name}.service

%files
%license LICENSE
%doc README.md
%{_sbindir}/%{name}
%{_unitdir}/%{name}.service
%config(noreplace) %attr(640,root,%{name}) %{_sysconfdir}/sysconfig/%{name}
%dir %attr(750,%{name},%{name}) %{_localstatedir}/lib/%{name}
%dir %attr(750,%{name},%{name}) %{_localstatedir}/log/%{name}

%changelog
* Wed Jan 01 2025 Maintainer <email@example.com> - 1.0.0-1
- Initial package
\`\`\`

---

## Shared Library Template

\`\`\`spec
Name:           libmylib
Version:        1.0.0
Release:        1%{?dist}
Summary:        A shared library for doing useful things

License:        LGPL-2.1-or-later
URL:            https://github.com/example/libmylib
Source0:        %{name}-%{version}.tar.gz

BuildRequires:  gcc
BuildRequires:  make
BuildRequires:  libtool

%description
libmylib provides APIs for common operations that applications
can use to simplify their code.

%package devel
Summary:        Development files for %{name}
Requires:       %{name}%{?_isa} = %{version}-%{release}

%description devel
This package contains header files and libraries needed to
develop applications that use %{name}.

%prep
%autosetup

%build
autoreconf -fiv
%configure --disable-static
%make_build

%install
%make_install
find %{buildroot} -name '*.la' -delete

%ldconfig_scriptlets

%files
%license COPYING
%doc README.md
%{_libdir}/libmylib.so.1*

%files devel
%{_includedir}/mylib.h
%{_libdir}/libmylib.so
%{_libdir}/pkgconfig/mylib.pc

%changelog
* Wed Jan 01 2025 Maintainer <email@example.com> - 1.0.0-1
- Initial package
\`\`\`

---

## Python Package Template

\`\`\`spec
%global pypi_name mypackage

Name:           python-%{pypi_name}
Version:        1.0.0
Release:        1%{?dist}
Summary:        A Python package for doing things

License:        MIT
URL:            https://pypi.org/project/%{pypi_name}
Source0:        %{pypi_source}

BuildArch:      noarch
BuildRequires:  python3-devel
BuildRequires:  python3-setuptools
BuildRequires:  python3-pytest

%global _description %{expand:
mypackage is a Python library that provides utilities
for common operations.}

%description %_description

%package -n python3-%{pypi_name}
Summary:        %{summary}
Requires:       python3-requests

%description -n python3-%{pypi_name} %_description

%prep
%autosetup -n %{pypi_name}-%{version}

%build
%py3_build

%install
%py3_install

%check
%pytest

%files -n python3-%{pypi_name}
%license LICENSE
%doc README.md
%{python3_sitelib}/%{pypi_name}/
%{python3_sitelib}/%{pypi_name}-%{version}*-info/

%changelog
* Wed Jan 01 2025 Maintainer <email@example.com> - 1.0.0-1
- Initial package
\`\`\`

---

## Go Application Template

\`\`\`spec
%global goipath     github.com/example/myapp
%global commit      abc123def456

Name:           myapp
Version:        1.0.0
Release:        1%{?dist}
Summary:        A Go application

License:        Apache-2.0
URL:            https://%{goipath}
Source0:        %{name}-%{version}.tar.gz

BuildRequires:  golang >= 1.21
BuildRequires:  git

%description
myapp is a modern application written in Go.

%prep
%autosetup

%build
export GOFLAGS="-buildmode=pie -trimpath"
go build -o %{name} ./cmd/%{name}

%install
install -D -m 755 %{name} %{buildroot}%{_bindir}/%{name}

%files
%license LICENSE
%doc README.md
%{_bindir}/%{name}

%changelog
* Wed Jan 01 2025 Maintainer <email@example.com> - 1.0.0-1
- Initial package
\`\`\`

---

## Rust Application Template

\`\`\`spec
Name:           myapp
Version:        1.0.0
Release:        1%{?dist}
Summary:        A Rust application

License:        MIT OR Apache-2.0
URL:            https://github.com/example/myapp
Source0:        %{name}-%{version}.tar.gz

BuildRequires:  rust-packaging >= 21
BuildRequires:  cargo

%description
myapp is a fast and safe application written in Rust.

%prep
%autosetup
%cargo_prep

%build
%cargo_build

%install
%cargo_install

%files
%license LICENSE-MIT LICENSE-APACHE
%doc README.md
%{_bindir}/%{name}

%changelog
* Wed Jan 01 2025 Maintainer <email@example.com> - 1.0.0-1
- Initial package
\`\`\`

---

## Systemd Service Unit Example

Include this as Source1 in daemon templates:

\`\`\`ini
[Unit]
Description=My Daemon Service
Documentation=man:mydaemon(8)
After=network.target

[Service]
Type=notify
ExecStart=/usr/sbin/mydaemon
ExecReload=/bin/kill -HUP $MAINPID
User=mydaemon
Group=mydaemon
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=/var/lib/mydaemon /var/log/mydaemon

[Install]
WantedBy=multi-user.target
\`\`\`
`;

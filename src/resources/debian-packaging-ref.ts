export const DEBIAN_PACKAGING_REFERENCE = `# Debian Packaging Reference

## debian/control Field Reference

### Source Stanza Fields
| Field | Required | Description |
|-------|----------|-------------|
| Source | Yes | Source package name |
| Section | Yes | Archive section (admin, devel, libs, net, utils, etc.) |
| Priority | Yes | Package priority (required, important, standard, optional) |
| Maintainer | Yes | Maintainer name and email |
| Uploaders | No | Co-maintainers |
| Build-Depends | Yes | Build-time dependencies |
| Build-Depends-Indep | No | Build deps for arch-independent packages |
| Standards-Version | Yes | Debian Policy version (e.g. 4.7.0) |
| Homepage | No | Upstream homepage URL |
| Vcs-Git | No | Version control URL |
| Vcs-Browser | No | Web-browsable VCS URL |
| Rules-Requires-Root | No | Whether rules needs root (no, binary-targets) |

### Binary Stanza Fields
| Field | Required | Description |
|-------|----------|-------------|
| Package | Yes | Binary package name |
| Architecture | Yes | any, all, or specific arch |
| Depends | Yes | Runtime dependencies (use \${shlibs:Depends}, \${misc:Depends}) |
| Pre-Depends | No | Must be installed before this package |
| Recommends | No | Packages that enhance functionality |
| Suggests | No | Optional packages |
| Conflicts | No | Cannot be installed alongside |
| Replaces | No | Files this package replaces |
| Provides | No | Virtual packages provided |
| Multi-Arch | No | same, foreign, allowed, no |
| Description | Yes | Short (first line) and long description |

## debian/rules Patterns

### Minimal dh
\`\`\`makefile
#!/usr/bin/make -f
%:
\tdh $@
\`\`\`

### With build system
\`\`\`makefile
%:
\tdh $@ --buildsystem=cmake
\`\`\`

### With addons
\`\`\`makefile
%:
\tdh $@ --with python3,systemd
\`\`\`

### Common overrides
\`\`\`makefile
override_dh_auto_configure:
\tdh_auto_configure -- -DCMAKE_BUILD_TYPE=Release

override_dh_auto_test:
\t# Skip tests during build
\t:

override_dh_install:
\tdh_install
\trm -f debian/package/usr/share/doc/package/LICENSE
\`\`\`

## debian/changelog Format

\`\`\`
package (version) distribution; urgency=urgency

  * Change description

 -- Maintainer Name <email@example.com>  Day, DD Mon YYYY HH:MM:SS +ZZZZ
\`\`\`

### Version Schemes
- **Native**: 1.0, 1.1, 2.0
- **Non-native**: 1.0-1, 1.0-2 (upstream-debian)
- **Epoch**: 2:1.0-1 (forces newer than any non-epoch version)
- **NMU**: 1.0-1.1 (non-maintainer upload)
- **Backport**: 1.0-1~bpo12+1

### dch Commands
| Command | Description |
|---------|-------------|
| dch --increment | Bump Debian revision |
| dch --newversion X | Set specific version |
| dch --append | Add entry to current block |
| dch --nmu | Non-maintainer upload version |
| dch --bpo | Backport version |
| dch --release | Finalize (UNRELEASED → target) |

## Common Lintian Tags

| Severity | Tag | Fix |
|----------|-----|-----|
| E | binary-without-manpage | Add man page in debian/manpages |
| E | copyright-not-using-common-license-for-gpl | Use /usr/share/common-licenses/GPL-3 |
| E | depends-on-essential-package-without-using-version | Remove from Depends |
| E | extended-description-is-empty | Add long description |
| W | no-upstream-changelog | Install upstream changelog |
| W | changelog-should-mention-nmu | Use dch --nmu |
| W | debian-watch-does-not-check-gpg-signature | Add pgpsigurlmangle to watch file |
| W | older-debian-watch-file-standard | Update watch file to version 4 |
| W | package-uses-old-debhelper-compat-version | Bump debhelper-compat (= 13) |
| I | no-homepage-field | Add Homepage to debian/control |
| I | spelling-error-in-binary | Fix spelling in source code |
| I | description-synopsis-starts-with-article | Don't start short description with A/An/The |

## DEP-5 Copyright Format

\`\`\`
Format: https://www.debian.org/doc/packaging-manuals/copyright-format/1.0/
Upstream-Name: package-name
Upstream-Contact: author@example.com
Source: https://example.com/package

Files: *
Copyright: 2024 Author Name
License: GPL-3+

Files: debian/*
Copyright: 2024 Maintainer Name
License: GPL-3+

License: GPL-3+
 This package is free software; you can redistribute it and/or modify
 it under the terms of the GNU General Public License as published by
 the Free Software Foundation; either version 3 of the License, or
 (at your option) any later version.
 .
 On Debian systems, the complete text of the GNU General Public License
 can be found in "/usr/share/common-licenses/GPL-3".
\`\`\`
`;

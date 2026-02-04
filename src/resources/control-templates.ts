export const CONTROL_TEMPLATES = `# debian/control Templates

## CLI Tool
\`\`\`
Source: mytool
Section: utils
Priority: optional
Maintainer: Your Name <your@email.com>
Build-Depends: debhelper-compat (= 13)
Standards-Version: 4.7.0
Homepage: https://example.com/mytool
Rules-Requires-Root: no

Package: mytool
Architecture: any
Depends: \${shlibs:Depends}, \${misc:Depends}
Description: Short description of mytool
 Long description of mytool that explains what it does
 and why someone would want to install it.
\`\`\`

## Daemon / Service
\`\`\`
Source: myservice
Section: net
Priority: optional
Maintainer: Your Name <your@email.com>
Build-Depends: debhelper-compat (= 13)
Standards-Version: 4.7.0
Homepage: https://example.com/myservice
Rules-Requires-Root: no

Package: myservice
Architecture: any
Depends: \${shlibs:Depends}, \${misc:Depends}, adduser
Pre-Depends: \${misc:Pre-Depends}
Description: Short description of myservice
 Long description of myservice daemon.
\`\`\`

## Shared Library
\`\`\`
Source: libfoo
Section: libs
Priority: optional
Maintainer: Your Name <your@email.com>
Build-Depends: debhelper-compat (= 13)
Standards-Version: 4.7.0
Homepage: https://example.com/libfoo
Rules-Requires-Root: no

Package: libfoo1
Architecture: any
Multi-Arch: same
Depends: \${shlibs:Depends}, \${misc:Depends}
Description: Foo library - runtime
 Long description of the foo library.

Package: libfoo-dev
Section: libdevel
Architecture: any
Multi-Arch: same
Depends: libfoo1 (= \${binary:Version}), \${misc:Depends}
Description: Foo library - development files
 Long description.
 .
 This package contains the development headers and static library.
\`\`\`

## Python Package
\`\`\`
Source: python-mylib
Section: python
Priority: optional
Maintainer: Your Name <your@email.com>
Build-Depends: debhelper-compat (= 13),
               dh-python,
               python3-all,
               python3-setuptools,
               python3-pytest
Standards-Version: 4.7.0
Homepage: https://example.com/mylib
Rules-Requires-Root: no

Package: python3-mylib
Architecture: all
Depends: \${python3:Depends}, \${misc:Depends}
Description: Short description of mylib
 Long description of the Python library.
\`\`\`

## Metapackage
\`\`\`
Source: my-suite
Section: metapackages
Priority: optional
Maintainer: Your Name <your@email.com>
Build-Depends: debhelper-compat (= 13)
Standards-Version: 4.7.0
Rules-Requires-Root: no

Package: my-suite
Architecture: all
Depends: pkg-a, pkg-b, pkg-c, \${misc:Depends}
Description: My suite of packages
 This is a metapackage that installs the complete suite.
\`\`\`

## Config-Only Package
\`\`\`
Source: my-config
Section: admin
Priority: optional
Maintainer: Your Name <your@email.com>
Build-Depends: debhelper-compat (= 13)
Standards-Version: 4.7.0
Rules-Requires-Root: no

Package: my-config
Architecture: all
Multi-Arch: foreign
Depends: \${misc:Depends}
Description: Configuration files for my system
 This package contains configuration files and templates.
\`\`\`
`;

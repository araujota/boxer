import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerInitPackageSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  projectDir: z.string().min(1).describe("Project directory to initialize packaging in"),
  packageName: z.string().min(1).describe("Name of the package to create"),
  packageType: z.enum(["cli", "daemon", "library", "python"]).describe("Type of package"),
  packageFormat: z.enum(["deb", "rpm"]).describe("Package format: deb or rpm"),
  version: z.string().default("1.0.0").describe("Initial package version"),
  maintainer: z.string().optional().describe("Maintainer name and email"),
  license: z.string().default("MIT").describe("License type"),
  summary: z.string().optional().describe("Short package summary/description"),
  timeout: z.number().default(120_000).describe("Timeout in milliseconds"),
});

type BoxerInitPackageInput = z.infer<typeof boxerInitPackageSchema>;

// Debian templates
function generateDebianControl(input: BoxerInitPackageInput): string {
  const arch = input.packageType === "library" || input.packageType === "python" ? "all" : "any";
  const section = {
    cli: "utils",
    daemon: "admin",
    library: "libs",
    python: "python",
  }[input.packageType];

  const buildDeps = ["debhelper-compat (= 13)"];
  if (input.packageType === "python") {
    buildDeps.push("dh-python", "python3-all", "python3-setuptools");
  }

  return `Source: ${input.packageName}
Section: ${section}
Priority: optional
Maintainer: ${input.maintainer || "Unknown <unknown@example.com>"}
Build-Depends: ${buildDeps.join(", ")}
Standards-Version: 4.7.0
Homepage: https://example.com/${input.packageName}
Rules-Requires-Root: no

Package: ${input.packageName}
Architecture: ${arch}
Depends: \${shlibs:Depends}, \${misc:Depends}${input.packageType === "python" ? ", ${python3:Depends}" : ""}
Description: ${input.summary || input.packageName}
 ${input.summary || `This is the ${input.packageName} package.`}
`;
}

function generateDebianRules(input: BoxerInitPackageInput): string {
  let dhWith = "";
  if (input.packageType === "daemon") {
    dhWith = " --with systemd";
  } else if (input.packageType === "python") {
    dhWith = " --with python3";
  }

  return `#!/usr/bin/make -f
%:
\tdh $@${dhWith}
`;
}

function generateDebianChangelog(input: BoxerInitPackageInput): string {
  const date = new Date().toUTCString().replace(/GMT$/, "+0000");
  return `${input.packageName} (${input.version}-1) unstable; urgency=medium

  * Initial release.

 -- ${input.maintainer || "Unknown <unknown@example.com>"}  ${date}
`;
}

function generateDebianCopyright(input: BoxerInitPackageInput): string {
  const year = new Date().getFullYear();
  return `Format: https://www.debian.org/doc/packaging-manuals/copyright-format/1.0/
Upstream-Name: ${input.packageName}
Upstream-Contact: ${input.maintainer || "Unknown <unknown@example.com>"}
Source: https://example.com/${input.packageName}

Files: *
Copyright: ${year} ${input.maintainer?.split("<")[0].trim() || "Unknown"}
License: ${input.license}

Files: debian/*
Copyright: ${year} ${input.maintainer?.split("<")[0].trim() || "Unknown"}
License: ${input.license}

License: ${input.license}
 See /usr/share/common-licenses/${input.license.toUpperCase()} or the LICENSE file.
`;
}

// RPM templates
function generateRpmSpec(input: BoxerInitPackageInput): string {
  const release = "1%{?dist}";

  const buildRequires = ["make"];
  if (input.packageType === "python") {
    buildRequires.push("python3-devel", "python3-setuptools");
  }

  const requires: string[] = [];
  if (input.packageType === "daemon") {
    requires.push("systemd");
  } else if (input.packageType === "python") {
    requires.push("python3");
  }

  // Build section based on type
  let buildSection = "# Build commands here\nmake %{?_smp_mflags}";
  let installSection = "# Install commands here\nmake install DESTDIR=%{buildroot}";

  if (input.packageType === "python") {
    buildSection = "%py3_build";
    installSection = "%py3_install";
  }

  // Files section based on type
  let filesSection = "%{_bindir}/*";
  if (input.packageType === "daemon") {
    filesSection = `%{_bindir}/*
%{_unitdir}/${input.packageName}.service`;
  } else if (input.packageType === "library") {
    filesSection = `%{_libdir}/*
%{_includedir}/*`;
  } else if (input.packageType === "python") {
    filesSection = `%{python3_sitelib}/*`;
  }

  const year = new Date().getFullYear();
  const date = new Date().toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "2-digit",
    year: "numeric",
  });

  return `Name:           ${input.packageName}
Version:        ${input.version}
Release:        ${release}
Summary:        ${input.summary || input.packageName}

License:        ${input.license}
URL:            https://example.com/${input.packageName}
Source0:        %{name}-%{version}.tar.gz

BuildRequires:  ${buildRequires.join("\nBuildRequires:  ")}
${requires.length > 0 ? "Requires:       " + requires.join("\nRequires:       ") : ""}

%description
${input.summary || `This is the ${input.packageName} package.`}

%prep
%autosetup

%build
${buildSection}

%install
${installSection}

%files
%license LICENSE
%doc README.md
${filesSection}

%changelog
* ${date} ${input.maintainer || "Unknown <unknown@example.com>"} - ${input.version}-1
- Initial package
`;
}

export async function boxerInitPackage(input: BoxerInitPackageInput) {
  try {
    // Ensure maintainer is set if possible
    let maintainer = input.maintainer;
    if (!maintainer) {
      const gitNameResult = await limaShell(input.name, "git config user.name", 5_000);
      const gitEmailResult = await limaShell(input.name, "git config user.email", 5_000);

      if (gitNameResult.exitCode === 0 && gitEmailResult.exitCode === 0) {
        const name = gitNameResult.stdout.trim();
        const email = gitEmailResult.stdout.trim();
        if (name && email) {
          maintainer = `${name} <${email}>`;
        }
      }
    }

    const inputWithMaintainer = { ...input, maintainer };
    const createdFiles: string[] = [];

    if (input.packageFormat === "deb") {
      // Create debian/ directory
      const debianDir = `${input.projectDir}/debian`;
      const mkdirResult = await limaShell(input.name, `mkdir -p '${debianDir}'`);
      if (mkdirResult.exitCode !== 0) {
        throw new BoxerError(
          "Failed to create debian directory",
          "INIT_PACKAGE_FAILED",
          mkdirResult.stderr
        );
      }

      // Generate and write files
      const files: Array<{ path: string; content: string }> = [
        { path: `${debianDir}/control`, content: generateDebianControl(inputWithMaintainer) },
        { path: `${debianDir}/rules`, content: generateDebianRules(inputWithMaintainer) },
        { path: `${debianDir}/changelog`, content: generateDebianChangelog(inputWithMaintainer) },
        { path: `${debianDir}/copyright`, content: generateDebianCopyright(inputWithMaintainer) },
        { path: `${debianDir}/compat`, content: "13\n" },
      ];

      if (input.packageType === "daemon") {
        files.push({
          path: `${debianDir}/${input.packageName}.service`,
          content: `[Unit]
Description=${input.summary || input.packageName}
After=network.target

[Service]
Type=simple
ExecStart=/usr/bin/${input.packageName}
Restart=on-failure

[Install]
WantedBy=multi-user.target
`,
        });
      }

      for (const file of files) {
        const writeResult = await limaShell(
          input.name,
          `cat > '${file.path}' << 'BOXEREOF'\n${file.content}\nBOXEREOF`
        );
        if (writeResult.exitCode !== 0) {
          throw new BoxerError(
            `Failed to write ${file.path}`,
            "INIT_PACKAGE_FAILED",
            writeResult.stderr
          );
        }
        createdFiles.push(file.path);
      }

      // Make rules executable
      await limaShell(input.name, `chmod +x '${debianDir}/rules'`);

    } else {
      // RPM format
      // Set up rpmbuild tree if not exists
      await limaShell(input.name, "rpmdev-setuptree 2>/dev/null || mkdir -p ~/rpmbuild/{BUILD,RPMS,SOURCES,SPECS,SRPMS}");

      const specContent = generateRpmSpec(inputWithMaintainer);
      const specPath = `${input.projectDir}/${input.packageName}.spec`;

      const writeResult = await limaShell(
        input.name,
        `cat > '${specPath}' << 'BOXEREOF'\n${specContent}\nBOXEREOF`
      );
      if (writeResult.exitCode !== 0) {
        throw new BoxerError(
          "Failed to write spec file",
          "INIT_PACKAGE_FAILED",
          writeResult.stderr
        );
      }
      createdFiles.push(specPath);

      // Create basic directory structure for SOURCES
      const sourcesDir = `${input.projectDir}/SOURCES`;
      await limaShell(input.name, `mkdir -p '${sourcesDir}'`);
      createdFiles.push(`${sourcesDir}/`);

      // Create a basic service file for daemon type
      if (input.packageType === "daemon") {
        const serviceContent = `[Unit]
Description=${input.summary || input.packageName}
After=network.target

[Service]
Type=simple
ExecStart=/usr/bin/${input.packageName}
Restart=on-failure

[Install]
WantedBy=multi-user.target
`;
        const servicePath = `${sourcesDir}/${input.packageName}.service`;
        await limaShell(
          input.name,
          `cat > '${servicePath}' << 'BOXEREOF'\n${serviceContent}\nBOXEREOF`
        );
        createdFiles.push(servicePath);
      }
    }

    const nextSteps = input.packageFormat === "deb"
      ? [
          "1. Edit debian/control to add Build-Depends and runtime Depends",
          "2. Edit debian/rules if custom build steps are needed",
          "3. Build with: dpkg-buildpackage -us -uc",
          "4. Lint with: boxer_lint",
        ]
      : [
          "1. Edit the .spec file to add BuildRequires and Requires",
          "2. Create source tarball in SOURCES/",
          "3. Build with: rpmbuild -ba <specfile>",
          "4. Lint with: boxer_rpmlint",
        ];

    return {
      content: [
        {
          type: "text" as const,
          text: [
            `## Package Initialized: ${input.packageName}`,
            "",
            `**Format:** ${input.packageFormat}`,
            `**Type:** ${input.packageType}`,
            `**Version:** ${input.version}`,
            "",
            "### Created Files",
            ...createdFiles.map((f) => `- ${f}`),
            "",
            "### Next Steps",
            ...nextSteps,
          ].join("\n"),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

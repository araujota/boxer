import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export const rpmPackageFromScratchArgs = {
  sourceUrl: z.string().describe("URL to upstream source tarball or git repo"),
  packageName: z.string().describe("Desired package name"),
  packageType: z.enum(["cli", "daemon", "library", "python"]).describe("Type of package"),
  distro: z.string().default("fedora").describe("Target distribution (fedora, rocky, almalinux, centos-stream, amazon-linux)"),
  distroVersion: z.string().default("40").describe("Target distribution version"),
};

export function registerRpmPackageFromScratch(server: McpServer): void {
  server.prompt(
    "rpm-package-from-scratch",
    "Create a new RPM package from upstream source",
    rpmPackageFromScratchArgs,
    async (args) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Create a new RPM package "${args.packageName}" (type: ${args.packageType}) from source at ${args.sourceUrl} targeting ${args.distro} ${args.distroVersion}.

## Instructions

1. Read the boxer://reference/rpm-packaging and boxer://reference/rpm-spec-templates resources for reference.

2. Create a VM:
   boxer_create(name="${args.packageName}-build", distro="${args.distro}", version="${args.distroVersion}", packages=[{name:"rpm-build"},{name:"rpmdevtools"},{name:"rpmlint"}])

3. Start the VM:
   boxer_start(name="${args.packageName}-build")

4. Set up rpmbuild directory structure:
   boxer_run_command(name="${args.packageName}-build", command="rpmdev-setuptree")

5. Download the upstream source into ~/rpmbuild/SOURCES/:
   boxer_run_command(name="${args.packageName}-build", command="cd ~/rpmbuild/SOURCES && curl -LO '${args.sourceUrl}'")

6. Use boxer_init_package to create the spec file skeleton:
   boxer_init_package(name="${args.packageName}-build", projectDir="~/rpmbuild/SPECS", packageName="${args.packageName}", packageType="${args.packageType}", packageFormat="rpm")

7. Edit the spec file to match the upstream source:
   - Set correct Version
   - Set correct Source0 filename
   - Add appropriate BuildRequires based on build system
   - Configure %build and %install sections
   - List all files in %files section

8. Install build dependencies:
   boxer_run_command(name="${args.packageName}-build", command="sudo dnf builddep -y ~/rpmbuild/SPECS/${args.packageName}.spec")

9. Build the package:
   boxer_run_command(name="${args.packageName}-build", command="rpmbuild -ba ~/rpmbuild/SPECS/${args.packageName}.spec")

10. Run rpmlint on the result:
    boxer_rpmlint(name="${args.packageName}-build", targetFile="~/rpmbuild/RPMS/**/*.rpm")

11. If rpmlint reports errors, fix them and rebuild.

12. Install and test:
    boxer_install_package(name="${args.packageName}-build", debPath="~/rpmbuild/RPMS/x86_64/${args.packageName}-*.rpm")

13. Iterate until rpmlint is clean and the package works correctly.

## Common Issues and Fixes

- **Installed but unpackaged files**: Add missing files to %files or use %exclude
- **Bad source**: Ensure Source0 filename matches the downloaded file
- **Build dependencies**: Use \`dnf builddep\` or add missing BuildRequires
- **Macro errors**: Check for typos in macro names like %{_bindir}

## Best Practices

- Use %autosetup instead of %setup for automatic patch application
- Use %make_build and %make_install macros
- Include %license and %doc directives
- Use architecture macros (%{_libdir}) instead of hardcoded paths
- Add proper changelog entries with each change`,
          },
        },
      ],
    })
  );
}

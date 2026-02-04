import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export const packageFromScratchArgs = {
  sourceUrl: z.string().describe("URL to upstream source tarball or git repo"),
  packageName: z.string().describe("Desired source package name"),
  packageType: z.enum(["cli", "daemon", "library", "python", "config"]).describe("Type of package"),
  distro: z.string().default("debian").describe("Target distribution"),
  distroVersion: z.string().default("12").describe("Target distribution version"),
};

export function registerPackageFromScratch(server: McpServer): void {
  server.prompt(
    "package-from-scratch",
    "Create a new Debian package from upstream source",
    packageFromScratchArgs,
    async (args) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Create a new Debian package "${args.packageName}" (type: ${args.packageType}) from source at ${args.sourceUrl} targeting ${args.distro} ${args.distroVersion}.

## Instructions

1. Read the boxer://reference/debian-packaging and boxer://reference/control-templates resources for reference.

2. Create a VM:
   boxer_create(name="${args.packageName}-build", distro="${args.distro}", version="${args.distroVersion}", packages=[{name:"build-essential"},{name:"devscripts"},{name:"dh-make"},{name:"lintian"}])

3. Start the VM:
   boxer_start(name="${args.packageName}-build")

4. Download/clone the upstream source into the VM and create the orig tarball:
   - For tarballs: download, rename to ${args.packageName}_VERSION.orig.tar.gz
   - For git: clone, tar czf ../packagename_version.orig.tar.gz

5. Run dh_make to create initial debian/ skeleton:
   boxer_run_command(name="${args.packageName}-build", command="cd /path/to/source && dh_make -s -y")

6. Edit debian/control using the appropriate template for ${args.packageType} from the control-templates resource.

7. Edit debian/rules as needed for the build system.

8. Create debian/copyright in DEP-5 format.

9. Build the package:
   boxer_run_command(name="${args.packageName}-build", command="cd /path/to/source && dpkg-buildpackage -us -uc")

10. Run lintian on the result:
    boxer_lint(name="${args.packageName}-build", targetFile="/path/to/*.changes")

11. If lintian reports errors, fix them and rebuild.

12. Install and test:
    boxer_install_package(name="${args.packageName}-build", debPath="/path/to/*.deb")

13. Iterate until lintian is clean and the package works correctly.`,
          },
        },
      ],
    })
  );
}

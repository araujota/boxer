import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export const newUpstreamReleaseArgs = {
  projectDir: z.string().describe("Project directory path"),
  newVersion: z.string().describe("New upstream version"),
  vmName: z.string().describe("Name of the VM"),
};

export function registerNewUpstreamRelease(server: McpServer): void {
  server.prompt(
    "new-upstream-release",
    "Update a Debian package to a new upstream release",
    newUpstreamReleaseArgs,
    async (args) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Update the Debian package in ${args.projectDir} to upstream version ${args.newVersion} on VM ${args.vmName}.

## Instructions

1. Detect the current project state:
   boxer_detect(projectDir="${args.projectDir}")

2. Download new upstream tarball (use uscan if watch file exists):
   boxer_run_command(name="${args.vmName}", command="cd '${args.projectDir}' && uscan --download-current-version --force-download")

3. Update debian/changelog:
   boxer_changelog(name="${args.vmName}", projectDir="${args.projectDir}", action="new-version", version="${args.newVersion}-1", message="New upstream release ${args.newVersion}", distribution="unstable")

4. If using quilt (3.0 quilt format), refresh patches:
   boxer_run_command(name="${args.vmName}", command="cd '${args.projectDir}' && while quilt push; do quilt refresh; done")

5. Build the package:
   boxer_run_command(name="${args.vmName}", command="cd '${args.projectDir}' && dpkg-buildpackage -us -uc", timeout=600000)

6. Run lintian:
   boxer_lint(name="${args.vmName}", targetFile="/path/to/*.changes")

7. Run autopkgtest if debian/tests/control exists:
   boxer_autopkgtest(name="${args.vmName}", targetFile="/path/to/*.changes")

8. Review results and iterate on any issues.`,
          },
        },
      ],
    })
  );
}

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export const backportArgs = {
  projectDir: z.string().describe("Project directory path"),
  targetDistro: z.string().describe("Target distribution (e.g. debian)"),
  targetVersion: z.string().describe("Target version (e.g. 12)"),
  targetCodename: z.string().describe("Target codename (e.g. bookworm)"),
  sourceVersion: z.string().optional().describe("Source version to backport"),
};

export function registerBackport(server: McpServer): void {
  server.prompt(
    "backport",
    "Backport a package to an older distribution",
    backportArgs,
    async (args) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Backport the package in ${args.projectDir} to ${args.targetDistro} ${args.targetVersion} (${args.targetCodename}).

## Backport Steps

1. **Create target VM**:
   boxer_create(name="backport-${args.targetCodename}", distro="${args.targetDistro}", version="${args.targetVersion}", packages=[{name:"build-essential"},{name:"devscripts"},{name:"lintian"}])
   boxer_start(name="backport-${args.targetCodename}")

2. **Detect current project**:
   boxer_detect(projectDir="${args.projectDir}")

3. **Update changelog for backport**:
   boxer_changelog(name="backport-${args.targetCodename}", projectDir="${args.projectDir}", action="backport", message="Rebuild for ${args.targetCodename}", distribution="${args.targetCodename}-backports")
   - This adds ~bpoNN+1 suffix to version

4. **Check Build-Depends are satisfiable**:
   boxer_run_command(name="backport-${args.targetCodename}", command="cd '${args.projectDir}' && dpkg-checkbuilddeps 2>&1")
   - If deps are unmet, may need to:
     - Lower version requirements
     - Backport dependencies first
     - Remove optional build-deps

5. **Install build dependencies**:
   boxer_run_command(name="backport-${args.targetCodename}", command="cd '${args.projectDir}' && sudo apt-get build-dep -y . 2>&1", timeout=300000)

6. **Build**:
   boxer_run_command(name="backport-${args.targetCodename}", command="cd '${args.projectDir}' && dpkg-buildpackage -us -uc", timeout=600000)

7. **Test installation**:
   boxer_install_package(name="backport-${args.targetCodename}", debPath="<deb-path>")

8. **Run lintian**:
   boxer_lint(name="backport-${args.targetCodename}", targetFile="<changes-file>")

9. **Run tests if available**:
   boxer_autopkgtest(name="backport-${args.targetCodename}", targetFile="<changes-file>")

10. **Review**: Verify the package works correctly on ${args.targetCodename}.`,
          },
        },
      ],
    })
  );
}

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export const debugBuildFailureArgs = {
  vmName: z.string().describe("Name of the VM"),
  projectDir: z.string().describe("Project directory path"),
  buildOutput: z.string().optional().describe("Previous build output to analyze"),
};

export function registerDebugBuildFailure(server: McpServer): void {
  server.prompt(
    "debug-build-failure",
    "Diagnose and fix a build failure",
    debugBuildFailureArgs,
    async (args) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Debug a build failure in ${args.projectDir} on VM ${args.vmName}.
${args.buildOutput ? `\nPrevious build output:\n\`\`\`\n${args.buildOutput}\n\`\`\`` : ""}

## Diagnostic Steps

1. **Check build dependencies**:
   boxer_run_command(name="${args.vmName}", command="cd '${args.projectDir}' && dpkg-checkbuilddeps 2>&1")
   - If unmet deps, install them first

2. **Run verbose rebuild**:
   boxer_run_command(name="${args.vmName}", command="cd '${args.projectDir}' && DEB_BUILD_OPTIONS=nostrip dpkg-buildpackage -us -uc 2>&1", timeout=600000)

3. **Analyze the output**:
   - Read the boxer://reference/common-errors resource for known error patterns
   - Identify the error category: missing-build-dep, compilation-error, linker-error, test-failure, quilt-patch-failure, cmake-error, meson-error
   - Extract the specific error lines

4. **Apply fixes based on category**:
   - **missing-build-dep**: Add to Build-Depends in debian/control, install via apt
   - **compilation-error**: Check source compatibility, compiler flags
   - **linker-error**: Add missing -dev packages to Build-Depends
   - **test-failure**: Use DEB_BUILD_OPTIONS=nocheck to skip tests temporarily
   - **quilt-patch-failure**: quilt push -f && quilt refresh
   - **cmake-error**: Install missing cmake packages
   - **meson-error**: Install missing meson dependencies

5. **Rebuild after fix**:
   boxer_run_command(name="${args.vmName}", command="cd '${args.projectDir}' && dpkg-buildpackage -us -uc", timeout=600000)

6. **Verify**: If build succeeds, run lintian to check for new issues.`,
          },
        },
      ],
    })
  );
}

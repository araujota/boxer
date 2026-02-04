import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export const fixLintianArgs = {
  vmName: z.string().describe("Name of the VM"),
  projectDir: z.string().describe("Project directory path"),
  lintianOutput: z.string().optional().describe("Previous lintian output to work from"),
};

export function registerFixLintian(server: McpServer): void {
  server.prompt(
    "fix-lintian",
    "Fix lintian warnings and errors in a Debian package",
    fixLintianArgs,
    async (args) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Fix lintian issues in ${args.projectDir} on VM ${args.vmName}.
${args.lintianOutput ? `\nExisting lintian output:\n\`\`\`\n${args.lintianOutput}\n\`\`\`` : ""}

## Instructions

1. ${args.lintianOutput ? "Use the provided lintian output." : `Run lintian to get current state:
   boxer_lint(name="${args.vmName}", targetFile="<changes-file>", includePedantic=true)`}

2. Read the boxer://reference/debian-packaging resource for fix guidance.

3. **Fix E: errors first** (these block upload):
   For each error tag:
   - Look up the tag in the debian-packaging reference
   - Apply the documented fix
   - Common fixes:
     - binary-without-manpage → add man page
     - copyright-not-using-common-license → update debian/copyright
     - depends-on-essential-package → remove from Depends
     - extended-description-is-empty → add long description

4. **Fix W: warnings next** (should fix before upload):
   - package-uses-old-debhelper-compat-version → bump compat level
   - no-upstream-changelog → install upstream changelog
   - debian-watch-does-not-check-gpg-signature → add pgpsigurlmangle

5. **Fix I: informational** (nice to fix):
   - no-homepage-field → add Homepage to control
   - spelling-error-in-binary → fix in source
   - description-synopsis-starts-with-article → rephrase

6. **Rebuild after fixes**:
   boxer_run_command(name="${args.vmName}", command="cd '${args.projectDir}' && dpkg-buildpackage -us -uc", timeout=600000)

7. **Re-run lintian to verify**:
   boxer_lint(name="${args.vmName}", targetFile="<new-changes-file>")

8. **Iterate** until all E: errors are gone and W: warnings are addressed.

9. Report final lintian status with before/after comparison.`,
          },
        },
      ],
    })
  );
}

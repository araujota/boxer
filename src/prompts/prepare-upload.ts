import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export const prepareUploadArgs = {
  vmName: z.string().describe("Name of the VM"),
  projectDir: z.string().describe("Project directory path"),
  target: z.enum(["unstable", "experimental", "backports"]).default("unstable").describe("Upload target"),
};

export function registerPrepareUpload(server: McpServer): void {
  server.prompt(
    "prepare-upload",
    "Prepare a package for upload to the Debian archive",
    prepareUploadArgs,
    async (args) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Prepare the package in ${args.projectDir} for upload to ${args.target} on VM ${args.vmName}.

## Pre-Upload Checklist

1. **Verify changelog**:
   boxer_run_command(name="${args.vmName}", command="head -5 '${args.projectDir}/debian/changelog'")
   - Distribution must NOT be UNRELEASED
   - Version scheme must match target (e.g., ~bpo for backports)

2. **Finalize changelog** (if UNRELEASED):
   boxer_changelog(name="${args.vmName}", projectDir="${args.projectDir}", action="finalize", distribution="${args.target}")

3. **Standards-Version check**:
   boxer_run_command(name="${args.vmName}", command="grep Standards-Version '${args.projectDir}/debian/control'")
   - Should be latest (4.7.0)

4. **Clean build from scratch**:
   boxer_run_command(name="${args.vmName}", command="cd '${args.projectDir}' && debian/rules clean && dpkg-buildpackage -us -uc", timeout=600000)

5. **Lintian must be clean** (zero E: tags):
   boxer_lint(name="${args.vmName}", targetFile="<changes-file>", includePedantic=true)
   - ALL E: errors must be resolved
   - W: warnings should be addressed or have good reason to ignore

6. **Autopkgtest**:
   boxer_autopkgtest(name="${args.vmName}", targetFile="<changes-file>")
   - All tests must pass

7. **Copyright verification**:
   boxer_run_command(name="${args.vmName}", command="cd '${args.projectDir}' && licensecheck -r --copyright . 2>/dev/null | head -30")
   - debian/copyright should cover all files

8. **Upload readiness checklist**:
   | Item | Status |
   |------|--------|
   | Changelog finalized (not UNRELEASED) | |
   | Distribution = ${args.target} | |
   | Standards-Version current | |
   | Clean build successful | |
   | Lintian: 0 errors | |
   | Lintian: warnings addressed | |
   | Autopkgtest: all passing | |
   | Copyright: complete | |

9. **Upload command** (for reference):
   dput ${args.target === "backports" ? "backports" : "mentors"} ../*.changes`,
          },
        },
      ],
    })
  );
}

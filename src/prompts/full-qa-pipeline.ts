import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export const fullQaPipelineArgs = {
  vmName: z.string().describe("Name of the VM"),
  changesFile: z.string().optional().describe("Path to .changes file"),
  debFile: z.string().optional().describe("Path to .deb file"),
  runPiuparts: z.enum(["yes", "no"]).default("no").describe("Whether to run piuparts"),
  targetDistro: z.string().optional().describe("Target distribution for lintian profile"),
};

export function registerFullQaPipeline(server: McpServer): void {
  server.prompt(
    "full-qa-pipeline",
    "Run a comprehensive QA pipeline on a built package",
    fullQaPipelineArgs,
    async (args) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `Run a full QA pipeline on VM ${args.vmName}.
${args.changesFile ? `Changes file: ${args.changesFile}` : "Find the most recent .changes file."}
${args.debFile ? `Deb file: ${args.debFile}` : "Find the most recent .deb file."}

## Pipeline Steps

1. **Lintian** — Run lintian on the .changes file with all info:
   boxer_lint(name="${args.vmName}", targetFile="<changes-file>", includePedantic=true)
   - Report all E: errors (must fix)
   - Report all W: warnings (should fix)
   - Report I: informational (nice to fix)

2. **Autopkgtest** — Run DEP-8 tests:
   boxer_autopkgtest(name="${args.vmName}", targetFile="<changes-file>")
   - Report pass/fail for each test case

3. ${args.runPiuparts === "yes" ? `**Piuparts** — Test install/upgrade/purge lifecycle:
   boxer_piuparts(name="${args.vmName}", debPath="<deb-file>")
   - Report each phase result` : "**Piuparts** — Skipped (set runPiuparts=yes to enable)"}

4. **Copyright check** — Verify debian/copyright covers all files:
   boxer_run_command(name="${args.vmName}", command="licensecheck -r . --copyright")

5. **Service integration** — If the package provides a systemd service:
   boxer_run_command(name="${args.vmName}", command="systemctl status <service> && journalctl -u <service> --no-pager -n 20")

6. **Summary Report** — Create a table:
   | Check | Status | Issues |
   |-------|--------|--------|
   | Lintian | PASS/FAIL | N errors, M warnings |
   | Autopkgtest | PASS/FAIL | N/M tests passed |
   | Piuparts | PASS/FAIL/SKIP | Phase results |
   | Copyright | OK/Issues | Missing files |
   | Service | OK/N/A | Status |`,
          },
        },
      ],
    })
  );
}

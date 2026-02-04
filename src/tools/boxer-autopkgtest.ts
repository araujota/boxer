import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";
import { checkAutopkgtestInstalled, installAutopkgtest } from "../lint/autopkgtest-install.js";
import { parseAutopkgtestOutput } from "../lint/autopkgtest-parser.js";
import type { AutopkgtestResult } from "../lint/autopkgtest-types.js";

export const boxerAutopkgtestSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  targetFile: z.string().min(1).describe("Path to .changes or .dsc file inside the VM"),
  testbed: z.enum(["null", "schroot"]).default("null").describe("Testbed type (null runs on current system)"),
  testNames: z.array(z.string()).optional().describe("Specific test names to run"),
  autoInstall: z.boolean().default(true).describe("Auto-install autopkgtest if missing"),
  timeout: z.number().default(600_000).describe("Timeout in milliseconds"),
});

type BoxerAutopkgtestInput = z.infer<typeof boxerAutopkgtestSchema>;

export async function boxerAutopkgtest(input: BoxerAutopkgtestInput) {
  try {
    // Check/install autopkgtest
    const installed = await checkAutopkgtestInstalled(input.name);
    if (!installed) {
      if (!input.autoInstall) {
        throw new BoxerError(
          "autopkgtest is not installed and autoInstall is disabled",
          "AUTOPKGTEST_NOT_INSTALLED"
        );
      }
      const installResult = await installAutopkgtest(input.name);
      if (!installResult.success) {
        throw new BoxerError(
          "Failed to install autopkgtest",
          "AUTOPKGTEST_INSTALL_FAILED",
          installResult.output
        );
      }
    }

    // Build autopkgtest command
    const args = [input.targetFile];
    if (input.testNames && input.testNames.length > 0) {
      args.push(`--test-name=${input.testNames.join(",")}`);
    }
    args.push("--");
    args.push(input.testbed === "null" ? "null" : `schroot ${input.testbed}`);

    const result = await limaShell(
      input.name,
      `sudo autopkgtest ${args.join(" ")}`,
      input.timeout
    );

    // Exit codes 8 and 16 indicate testbed errors
    if (result.exitCode === 8 || result.exitCode === 16) {
      throw new BoxerError(
        "autopkgtest testbed error",
        "AUTOPKGTEST_TESTBED_ERROR",
        [result.stdout, result.stderr].filter(Boolean).join("\n")
      );
    }

    const parsed = parseAutopkgtestOutput(
      result.stdout,
      result.stderr,
      result.exitCode,
      input.targetFile
    );

    return {
      content: [
        {
          type: "text" as const,
          text: formatAutopkgtestResult(parsed),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

function formatAutopkgtestResult(result: AutopkgtestResult): string {
  const lines = [
    `## Autopkgtest Results: ${result.targetFile}`,
    `Status: ${result.passed ? "PASSED" : "FAILED"}`,
    `Summary: ${result.summary}`,
    "",
  ];

  if (result.tests.length > 0) {
    lines.push("### Test Cases");
    for (const test of result.tests) {
      const icon = test.status === "PASS" ? "+" : test.status === "FAIL" ? "-" : "~";
      let line = `${icon} **${test.name}**: ${test.status}`;
      if (test.durationSeconds !== undefined) {
        line += ` (${test.durationSeconds}s)`;
      }
      if (test.message) {
        line += ` — ${test.message}`;
      }
      lines.push(line);
    }
  }

  return lines.join("\n");
}

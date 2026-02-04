import { z } from "zod";
import { formatToolError } from "../utils/errors.js";
import { runMatrix } from "../matrix/matrix-runner.js";
import type { MatrixResult } from "../matrix/types.js";

const matrixTargetSchema = z.object({
  distro: z.string().min(1),
  version: z.string().min(1),
});

export const boxerMatrixSchema = z.object({
  targets: z.array(matrixTargetSchema).min(1).describe("List of distro/version targets to test"),
  testCommand: z.string().min(1).describe("Command to run in each VM"),
  debPath: z.string().optional().describe("Host path to .deb file to copy into VMs"),
  setupCommand: z.string().optional().describe("Setup command to run before test command"),
  timeout: z.number().default(600_000).describe("Timeout per VM in milliseconds"),
  cleanup: z.boolean().default(true).describe("Clean up VMs after testing"),
});

type BoxerMatrixInput = z.infer<typeof boxerMatrixSchema>;

export async function boxerMatrix(input: BoxerMatrixInput) {
  try {
    const result = await runMatrix(input.targets, input.testCommand, {
      debPath: input.debPath,
      setupCommand: input.setupCommand,
      timeout: input.timeout,
      cleanup: input.cleanup,
    });

    return {
      content: [
        {
          type: "text" as const,
          text: formatMatrixResult(result),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

function formatMatrixResult(result: MatrixResult): string {
  const lines = [
    `## Matrix Test Results`,
    `Status: ${result.allPassed ? "ALL PASSED" : "FAILURES"}`,
    `Summary: ${result.summary}`,
    "",
    "| Distro | Version | Status | Duration | Exit |",
    "|--------|---------|--------|----------|------|",
  ];

  for (const r of result.results) {
    const status = r.success ? "PASS" : "FAIL";
    const duration = r.durationMs > 0 ? `${(r.durationMs / 1000).toFixed(1)}s` : "-";
    lines.push(
      `| ${r.target.distro} | ${r.target.version} | ${status} | ${duration} | ${r.exitCode} |`
    );
  }

  // Show errors for failed targets
  const failures = result.results.filter((r) => !r.success);
  if (failures.length > 0) {
    lines.push("", "### Failures");
    for (const f of failures) {
      lines.push(
        `\n**${f.target.distro} ${f.target.version}:**`,
        f.error ?? f.stderr.slice(0, 500)
      );
    }
  }

  return lines.join("\n");
}

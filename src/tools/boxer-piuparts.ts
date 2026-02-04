import { z } from "zod";
import { formatToolError, BoxerError } from "../utils/errors.js";
import { ensurePiupartsInstalled, runPiuparts } from "../testing/piuparts.js";
import type { PiupartsResult } from "../testing/piuparts.js";

export const boxerPiupartsSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  debPath: z.string().min(1).describe("Path to .deb file inside the VM"),
  existingChroot: z.string().optional().describe("Path to existing chroot (defaults to /)"),
  timeout: z.number().default(600_000).describe("Timeout in milliseconds"),
  extraArgs: z.array(z.string()).optional().describe("Extra arguments to pass to piuparts"),
});

type BoxerPiupartsInput = z.infer<typeof boxerPiupartsSchema>;

export async function boxerPiuparts(input: BoxerPiupartsInput) {
  try {
    // Ensure piuparts is installed
    const installResult = await ensurePiupartsInstalled(input.name);
    if (!installResult.success) {
      throw new BoxerError(
        "Failed to install piuparts",
        "PIUPARTS_INSTALL_FAILED",
        installResult.output
      );
    }

    const result = await runPiuparts(input.name, input.debPath, {
      existingChroot: input.existingChroot,
      extraArgs: input.extraArgs,
      timeout: input.timeout,
    });

    return {
      content: [
        {
          type: "text" as const,
          text: formatPiupartsResult(result),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

function formatPiupartsResult(result: PiupartsResult): string {
  const lines = [
    `## Piuparts Results`,
    `Status: ${result.passed ? "PASSED" : "FAILED"}`,
    `Summary: ${result.summary}`,
    "",
    "### Phases",
  ];

  for (const phase of result.phases) {
    const icon = phase.passed ? "+" : "-";
    lines.push(`${icon} **${phase.name}**: ${phase.passed ? "OK" : "FAILED"}`);
  }

  if (result.warnings.length > 0) {
    lines.push("", "### Warnings");
    for (const w of result.warnings) {
      lines.push(`- ${w}`);
    }
  }

  if (result.errors.length > 0) {
    lines.push("", "### Errors");
    for (const e of result.errors) {
      lines.push(`- ${e}`);
    }
  }

  return lines.join("\n");
}

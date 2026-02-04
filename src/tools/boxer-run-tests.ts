import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError } from "../utils/errors.js";

export const boxerRunTestsSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  command: z.string().min(1).describe("Test command to execute inside the VM"),
  timeout: z.number().min(1000).default(600_000).describe("Timeout in milliseconds (default 10 min for tests)"),
});

type BoxerRunTestsInput = z.infer<typeof boxerRunTestsSchema>;

export async function boxerRunTests(input: BoxerRunTestsInput) {
  try {
    const result = await limaShell(input.name, input.command, input.timeout);

    const fullOutput = [result.stdout, result.stderr].filter(Boolean).join("\n");

    // Extract a summary from the last few lines
    const lines = fullOutput.split("\n");
    const summaryLines = lines.slice(-20).join("\n");

    const passed = result.exitCode === 0;

    return {
      content: [
        {
          type: "text" as const,
          text: [
            `## Test Result: ${passed ? "PASSED" : "FAILED"}`,
            `Exit code: ${result.exitCode}`,
            "",
            "### Summary (last 20 lines)",
            "```",
            summaryLines,
            "```",
            "",
            "### Full Output",
            "```",
            fullOutput,
            "```",
          ].join("\n"),
        },
      ],
      ...(result.exitCode !== 0 ? { isError: true as const } : {}),
    };
  } catch (error) {
    return formatToolError(error);
  }
}

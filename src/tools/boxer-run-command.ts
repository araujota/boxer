import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError } from "../utils/errors.js";

export const boxerRunCommandSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  command: z.string().min(1).describe("Shell command to execute inside the VM"),
  timeout: z.number().min(1000).default(120_000).describe("Timeout in milliseconds"),
});

type BoxerRunCommandInput = z.infer<typeof boxerRunCommandSchema>;

export async function boxerRunCommand(input: BoxerRunCommandInput) {
  try {
    const result = await limaShell(input.name, input.command, input.timeout);

    const parts: string[] = [];
    if (result.stdout) parts.push(`stdout:\n${result.stdout}`);
    if (result.stderr) parts.push(`stderr:\n${result.stderr}`);
    parts.push(`exit code: ${result.exitCode}`);

    return {
      content: [
        {
          type: "text" as const,
          text: parts.join("\n\n"),
        },
      ],
      ...(result.exitCode !== 0 ? { isError: true as const } : {}),
    };
  } catch (error) {
    return formatToolError(error);
  }
}

import { z } from "zod";
import { getVM } from "../state/vm-state.js";
import { limaShell } from "../lima/commands.js";
import { formatToolError } from "../utils/errors.js";

export const boxerLogsSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  lines: z.number().min(1).default(50).describe("Number of log lines to return"),
  service: z.string().optional().describe("Filter logs by systemd service/unit name"),
  since: z.string().optional().describe("Show logs since timestamp (e.g. '5 min ago', '2024-01-01')"),
  source: z.enum(["journal", "dpkg", "apt-history", "apt-term"]).default("journal").describe(
    "Log source: journal (systemd), dpkg (/var/log/dpkg.log), apt-history (/var/log/apt/history.log), apt-term (/var/log/apt/term.log)"
  ),
});

type BoxerLogsInput = z.infer<typeof boxerLogsSchema>;

export async function boxerLogs(input: BoxerLogsInput) {
  try {
    // Non-journal sources
    if (input.source !== "journal") {
      const logPaths: Record<string, string> = {
        dpkg: "/var/log/dpkg.log",
        "apt-history": "/var/log/apt/history.log",
        "apt-term": "/var/log/apt/term.log",
      };
      const logPath = logPaths[input.source];

      const result = await limaShell(
        input.name,
        `tail -n ${input.lines} '${logPath}' 2>/dev/null || echo 'Log file not found: ${logPath}'`
      );

      return {
        content: [
          {
            type: "text" as const,
            text: `Logs from VM "${input.name}" (${input.source}):\n\n${result.stdout}`,
          },
        ],
      };
    }

    const vm = getVM(input.name);

    // Try in-memory buffer first (no service/since filters)
    if (vm?.logStreamer?.isRunning() && !input.service && !input.since) {
      const lines = vm.logStreamer.getLines(input.lines);
      if (lines.length > 0) {
        return {
          content: [
            {
              type: "text" as const,
              text: `Logs from VM "${input.name}" (buffered, ${lines.length} lines):\n\n${lines.join("\n")}`,
            },
          ],
        };
      }
    }

    // Fall back to running journalctl directly
    const args = [`sudo journalctl --no-pager -n ${input.lines}`];
    if (input.service) args.push(`-u ${input.service}`);
    if (input.since) args.push(`--since "${input.since}"`);

    const result = await limaShell(input.name, args.join(" "));

    if (result.exitCode !== 0) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Failed to retrieve logs: ${result.stderr}`,
          },
        ],
        isError: true as const,
      };
    }

    return {
      content: [
        {
          type: "text" as const,
          text: `Logs from VM "${input.name}":\n\n${result.stdout}`,
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

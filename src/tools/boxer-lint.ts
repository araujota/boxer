import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";
import { checkLintianInstalled, installLintian } from "../lint/install.js";
import { parseLintianOutput } from "../lint/parser.js";
import type { LintianResult, LintianTag } from "../lint/types.js";

export const boxerLintSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  targetFile: z.string().min(1).describe("Path to .deb or .changes file inside the VM"),
  profile: z.string().optional().describe("Lintian profile to use"),
  suppressTags: z.array(z.string()).optional().describe("Lintian tags to suppress"),
  includePedantic: z.boolean().default(false).describe("Include pedantic tags"),
  autoInstall: z.boolean().default(true).describe("Auto-install lintian if missing"),
  timeout: z.number().default(300_000).describe("Timeout in milliseconds"),
});

type BoxerLintInput = z.infer<typeof boxerLintSchema>;

export async function boxerLint(input: BoxerLintInput) {
  try {
    // Check/install lintian
    const installed = await checkLintianInstalled(input.name);
    if (!installed) {
      if (!input.autoInstall) {
        throw new BoxerError(
          "Lintian is not installed and autoInstall is disabled",
          "LINTIAN_NOT_INSTALLED"
        );
      }
      const installResult = await installLintian(input.name);
      if (!installResult.success) {
        throw new BoxerError(
          "Failed to install lintian",
          "LINTIAN_INSTALL_FAILED",
          installResult.output
        );
      }
    }

    // Build lintian command
    const args = ["-i", "--display-info", "--color=never"];
    if (input.profile) args.push(`--profile=${input.profile}`);
    if (input.includePedantic) args.push("--display-experimental");
    if (input.suppressTags) {
      for (const tag of input.suppressTags) {
        args.push(`--suppress-tags=${tag}`);
      }
    }
    args.push(input.targetFile);

    const result = await limaShell(
      input.name,
      `lintian ${args.join(" ")}`,
      input.timeout
    );

    // Exit code 2 means internal error
    if (result.exitCode === 2) {
      throw new BoxerError(
        "Lintian internal error",
        "LINTIAN_EXECUTION_ERROR",
        result.stderr
      );
    }

    const parsed = parseLintianOutput(
      result.stdout,
      result.stderr,
      result.exitCode,
      input.targetFile
    );

    return {
      content: [
        {
          type: "text" as const,
          text: formatLintianResult(parsed),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

function formatLintianResult(result: LintianResult): string {
  const lines = [
    `## Lintian Results: ${result.targetFile}`,
    `Status: ${result.passed ? "PASSED" : "FAILED"}`,
    `Summary: ${result.summary}`,
    "",
  ];

  const grouped = groupBySeverity(result.tags);

  for (const [severity, tags] of grouped) {
    if (tags.length === 0) continue;
    lines.push(`### ${severity.toUpperCase()} (${tags.length})`);
    for (const tag of tags) {
      lines.push(`- **${tag.tagName}** (${tag.package})${tag.extra ? `: ${tag.extra}` : ""}`);
      if (tag.description) {
        lines.push(`  ${tag.description}`);
      }
    }
    lines.push("");
  }

  return lines.join("\n");
}

function groupBySeverity(tags: LintianTag[]): Map<string, LintianTag[]> {
  const groups = new Map<string, LintianTag[]>();
  const order = ["error", "warning", "info", "pedantic", "experimental", "override"];
  for (const sev of order) {
    groups.set(sev, []);
  }
  for (const tag of tags) {
    const group = groups.get(tag.severity);
    if (group) group.push(tag);
  }
  return groups;
}

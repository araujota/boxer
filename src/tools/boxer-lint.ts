import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";
import { checkLintianInstalled, installLintian } from "../lint/install.js";
import { parseLintianOutput } from "../lint/parser.js";
import { getLintCache } from "../lint/cache.js";
import type { LintianResult, LintianTag } from "../lint/types.js";

export const boxerLintSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  targetFile: z.string().min(1).describe("Path to .deb or .changes file inside the VM"),
  profile: z.string().optional().describe("Lintian profile to use"),
  suppressTags: z.array(z.string()).optional().describe("Lintian tags to suppress"),
  includePedantic: z.boolean().default(false).describe("Include pedantic tags"),
  autoInstall: z.boolean().default(true).describe("Auto-install lintian if missing"),
  timeout: z.number().default(300_000).describe("Timeout in milliseconds"),
  useCache: z.boolean().default(true).describe("Use cached results if available"),
});

type BoxerLintInput = z.infer<typeof boxerLintSchema>;

export async function boxerLint(input: BoxerLintInput) {
  try {
    // Compute file hash for caching
    let fileHash: string | undefined;
    if (input.useCache) {
      const hashResult = await limaShell(
        input.name,
        `sha256sum "${input.targetFile}" 2>/dev/null | cut -d' ' -f1`,
        10_000
      );
      if (hashResult.exitCode === 0 && hashResult.stdout.trim()) {
        fileHash = hashResult.stdout.trim();

        // Check cache
        const cache = getLintCache();
        const cached = cache.get(fileHash);
        if (cached) {
          return {
            content: [
              {
                type: "text" as const,
                text: formatLintianResult(cached, true),
              },
            ],
          };
        }
      }
    }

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

    // Cache the result
    if (input.useCache && fileHash) {
      const cache = getLintCache();
      cache.set(fileHash, parsed);
    }

    return {
      content: [
        {
          type: "text" as const,
          text: formatLintianResult(parsed, false),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

function formatLintianResult(result: LintianResult, fromCache: boolean): string {
  const lines = [
    `## Lintian Results: ${result.targetFile}${fromCache ? " (cached)" : ""}`,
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

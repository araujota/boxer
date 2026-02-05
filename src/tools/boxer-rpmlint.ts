import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerRpmlintSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  targetFile: z.string().min(1).describe("Path to .rpm or .spec file to lint"),
  strict: z.boolean().default(false).describe("Treat warnings as errors"),
  config: z.string().optional().describe("Path to custom rpmlint config file"),
  autoInstall: z.boolean().default(true).describe("Auto-install rpmlint if not present"),
  timeout: z.number().default(300_000).describe("Timeout in milliseconds"),
});

export interface RpmlintIssue {
  package: string;
  code: string;
  message: string;
  severity: "error" | "warning";
}

export interface RpmlintResult {
  passed: boolean;
  errors: RpmlintIssue[];
  warnings: RpmlintIssue[];
  summary: string;
  rawOutput: string;
}

type BoxerRpmlintInput = z.infer<typeof boxerRpmlintSchema>;

function parseRpmlintOutput(output: string): { errors: RpmlintIssue[]; warnings: RpmlintIssue[] } {
  const errors: RpmlintIssue[] = [];
  const warnings: RpmlintIssue[] = [];

  const lines = output.split("\n");

  for (const line of lines) {
    // rpmlint output format: package: E: error-code message
    // or: package: W: warning-code message
    const errorMatch = line.match(/^([^:]+):\s*E:\s*(\S+)\s*(.*)/);
    if (errorMatch) {
      errors.push({
        package: errorMatch[1].trim(),
        code: errorMatch[2],
        message: errorMatch[3].trim(),
        severity: "error",
      });
      continue;
    }

    const warningMatch = line.match(/^([^:]+):\s*W:\s*(\S+)\s*(.*)/);
    if (warningMatch) {
      warnings.push({
        package: warningMatch[1].trim(),
        code: warningMatch[2],
        message: warningMatch[3].trim(),
        severity: "warning",
      });
    }
  }

  return { errors, warnings };
}

export async function boxerRpmlint(input: BoxerRpmlintInput) {
  try {
    // Check if rpmlint is installed
    const checkResult = await limaShell(input.name, "which rpmlint", 10_000);
    if (checkResult.exitCode !== 0) {
      if (!input.autoInstall) {
        throw new BoxerError(
          "rpmlint is not installed. Set autoInstall=true to install it.",
          "RPMLINT_NOT_INSTALLED"
        );
      }

      // Try to install rpmlint
      const installResult = await limaShell(
        input.name,
        "sudo dnf install -y rpmlint || sudo yum install -y rpmlint",
        120_000
      );
      if (installResult.exitCode !== 0) {
        throw new BoxerError(
          "Failed to install rpmlint",
          "RPMLINT_INSTALL_FAILED",
          installResult.stderr
        );
      }
    }

    // Build rpmlint command
    const args: string[] = [];
    if (input.strict) {
      args.push("--strict");
    }
    if (input.config) {
      args.push(`--config '${input.config}'`);
    }
    args.push(`'${input.targetFile}'`);

    const lintResult = await limaShell(
      input.name,
      `rpmlint ${args.join(" ")} 2>&1`,
      input.timeout
    );

    const rawOutput = lintResult.stdout + lintResult.stderr;
    const { errors, warnings } = parseRpmlintOutput(rawOutput);

    const passed = errors.length === 0 && (!input.strict || warnings.length === 0);

    const result: RpmlintResult = {
      passed,
      errors,
      warnings,
      summary: `${errors.length} error(s), ${warnings.length} warning(s)`,
      rawOutput,
    };

    // Format output
    const lines = [
      `## rpmlint Results: ${input.targetFile}`,
      "",
      `**Status:** ${passed ? "PASSED" : "FAILED"}`,
      `**Summary:** ${result.summary}`,
      "",
    ];

    if (errors.length > 0) {
      lines.push("### Errors");
      for (const err of errors) {
        lines.push(`- **${err.code}**: ${err.message}`);
      }
      lines.push("");
    }

    if (warnings.length > 0) {
      lines.push("### Warnings");
      for (const warn of warnings) {
        lines.push(`- **${warn.code}**: ${warn.message}`);
      }
      lines.push("");
    }

    if (errors.length === 0 && warnings.length === 0) {
      lines.push("No issues found.");
    }

    return {
      content: [
        {
          type: "text" as const,
          text: lines.join("\n"),
        },
      ],
      isError: !passed,
    };
  } catch (error) {
    return formatToolError(error);
  }
}

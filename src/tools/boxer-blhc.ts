import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerBlhcSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  buildLog: z.string().min(1).describe("Path to build log file inside the VM"),
  arch: z.string().optional().describe("Target architecture (e.g., amd64, arm64)"),
  all: z.boolean().default(false).describe("Check all lines, not just compiler calls"),
  pie: z.boolean().default(true).describe("Check for Position Independent Executable flags"),
  stackProtector: z.boolean().default(true).describe("Check for stack protector flags"),
  fortify: z.boolean().default(true).describe("Check for fortify source flags"),
  relro: z.boolean().default(true).describe("Check for RELRO flags"),
  bindnow: z.boolean().default(true).describe("Check for BINDNOW flags"),
  color: z.boolean().default(false).describe("Use colored output"),
  timeout: z.number().default(120_000).describe("Timeout in milliseconds"),
});

type BoxerBlhcInput = z.infer<typeof boxerBlhcSchema>;

export interface BlhcIssue {
  line: number;
  type: "pie" | "stackprotector" | "fortify" | "relro" | "bindnow" | "other";
  severity: "error" | "warning";
  message: string;
  command?: string;
}

export interface BlhcResult {
  success: boolean;
  passed: boolean;
  issues: BlhcIssue[];
  summary: {
    pie: { missing: number; total: number };
    stackProtector: { missing: number; total: number };
    fortify: { missing: number; total: number };
    relro: { missing: number; total: number };
    bindnow: { missing: number; total: number };
  };
  message: string;
  rawOutput: string;
}

export async function boxerBlhc(input: BoxerBlhcInput) {
  try {
    // Check if blhc is installed
    const checkResult = await limaShell(input.name, "which blhc", 10_000);
    if (checkResult.exitCode !== 0) {
      // Try to install blhc
      const installResult = await limaShell(
        input.name,
        "sudo apt-get update -qq && sudo apt-get install -y -qq blhc",
        120_000
      );
      if (installResult.exitCode !== 0) {
        throw new BoxerError(
          "Failed to install blhc (Build Log Hardening Check)",
          "BLHC_INSTALL_FAILED",
          installResult.stderr
        );
      }
    }

    // Build blhc command
    const args: string[] = [];

    if (input.arch) {
      args.push(`--arch=${input.arch}`);
    }

    if (input.all) {
      args.push("--all");
    }

    if (!input.pie) args.push("--ignore-flag=-fPIE");
    if (!input.stackProtector) args.push("--ignore-flag=-fstack-protector");
    if (!input.fortify) args.push("--ignore-flag=-D_FORTIFY_SOURCE");
    if (!input.relro) args.push("--ignore-flag=-Wl,-z,relro");
    if (!input.bindnow) args.push("--ignore-flag=-Wl,-z,now");

    if (input.color) {
      args.push("--color");
    }

    args.push(`"${input.buildLog}"`);

    const result = await limaShell(
      input.name,
      `blhc ${args.join(" ")}`,
      input.timeout
    );

    const parsed = parseBlhcOutput(result.stdout, result.stderr, result.exitCode);

    return {
      content: [
        {
          type: "text" as const,
          text: formatBlhcResult(parsed),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

function parseBlhcOutput(stdout: string, stderr: string, exitCode: number): BlhcResult {
  const combined = `${stdout}\n${stderr}`.trim();
  const issues: BlhcIssue[] = [];

  const summary = {
    pie: { missing: 0, total: 0 },
    stackProtector: { missing: 0, total: 0 },
    fortify: { missing: 0, total: 0 },
    relro: { missing: 0, total: 0 },
    bindnow: { missing: 0, total: 0 },
  };

  // Parse issue lines
  // blhc output format: "CFLAGS missing (-fPIE): gcc -o foo foo.c"
  const lines = combined.split("\n");
  let lineNum = 0;

  for (const line of lines) {
    lineNum++;

    // Skip empty lines
    if (!line.trim()) continue;

    // Parse missing flags
    const missingMatch = line.match(/^(\w+)\s+missing\s+\(([^)]+)\):\s*(.*)$/i);
    if (missingMatch) {
      const [, flagType, missingFlags, command] = missingMatch;

      let type: BlhcIssue["type"] = "other";
      if (missingFlags.includes("-fPIE") || missingFlags.includes("-pie")) {
        type = "pie";
        summary.pie.missing++;
        summary.pie.total++;
      } else if (missingFlags.includes("stack-protector")) {
        type = "stackprotector";
        summary.stackProtector.missing++;
        summary.stackProtector.total++;
      } else if (missingFlags.includes("FORTIFY")) {
        type = "fortify";
        summary.fortify.missing++;
        summary.fortify.total++;
      } else if (missingFlags.includes("relro")) {
        type = "relro";
        summary.relro.missing++;
        summary.relro.total++;
      } else if (missingFlags.includes("-z,now") || missingFlags.includes("bindnow")) {
        type = "bindnow";
        summary.bindnow.missing++;
        summary.bindnow.total++;
      }

      issues.push({
        line: lineNum,
        type,
        severity: "error",
        message: `${flagType} missing (${missingFlags})`,
        command: command.trim(),
      });
    }

    // Parse summary lines
    const summaryMatch = line.match(/^(\d+)\s+(\w+)\s+(?:calls|lines)/i);
    if (summaryMatch) {
      // This updates totals from summary output
    }
  }

  const passed = exitCode === 0 && issues.length === 0;
  const success = exitCode === 0 || exitCode === 1; // blhc returns 1 for issues found

  let message: string;
  if (passed) {
    message = "All hardening flags are present - build is properly hardened";
  } else if (issues.length > 0) {
    message = `Found ${issues.length} hardening issue(s)`;
  } else {
    message = `blhc completed with exit code ${exitCode}`;
  }

  return {
    success,
    passed,
    issues,
    summary,
    message,
    rawOutput: combined,
  };
}

function formatBlhcResult(result: BlhcResult): string {
  const lines = [
    "## Build Log Hardening Check (blhc)",
    "",
    `**Status:** ${result.passed ? "PASSED - All hardening flags present" : "ISSUES FOUND"}`,
    `**Message:** ${result.message}`,
  ];

  // Summary by category
  const summaryItems: string[] = [];
  if (result.summary.pie.missing > 0) {
    summaryItems.push(`PIE: ${result.summary.pie.missing} missing`);
  }
  if (result.summary.stackProtector.missing > 0) {
    summaryItems.push(`Stack Protector: ${result.summary.stackProtector.missing} missing`);
  }
  if (result.summary.fortify.missing > 0) {
    summaryItems.push(`Fortify: ${result.summary.fortify.missing} missing`);
  }
  if (result.summary.relro.missing > 0) {
    summaryItems.push(`RELRO: ${result.summary.relro.missing} missing`);
  }
  if (result.summary.bindnow.missing > 0) {
    summaryItems.push(`BINDNOW: ${result.summary.bindnow.missing} missing`);
  }

  if (summaryItems.length > 0) {
    lines.push("", "### Summary", summaryItems.join(", "));
  }

  // Detailed issues
  if (result.issues.length > 0) {
    lines.push("", "### Issues");

    // Group by type
    const byType = new Map<string, BlhcIssue[]>();
    for (const issue of result.issues) {
      const existing = byType.get(issue.type) || [];
      existing.push(issue);
      byType.set(issue.type, existing);
    }

    for (const [type, typeIssues] of byType) {
      lines.push("", `#### ${formatIssueType(type)} (${typeIssues.length})`);
      for (const issue of typeIssues.slice(0, 10)) { // Limit to first 10
        lines.push(`- Line ${issue.line}: ${issue.message}`);
        if (issue.command) {
          lines.push(`  \`${issue.command.slice(0, 100)}${issue.command.length > 100 ? "..." : ""}\``);
        }
      }
      if (typeIssues.length > 10) {
        lines.push(`- ... and ${typeIssues.length - 10} more`);
      }
    }
  }

  // Recommendations
  if (!result.passed) {
    lines.push("", "### Recommendations");
    if (result.summary.pie.missing > 0) {
      lines.push("- Add `-fPIE` to CFLAGS and `-pie` to LDFLAGS for PIE support");
    }
    if (result.summary.stackProtector.missing > 0) {
      lines.push("- Add `-fstack-protector-strong` to CFLAGS for stack protection");
    }
    if (result.summary.fortify.missing > 0) {
      lines.push("- Add `-D_FORTIFY_SOURCE=2` to CPPFLAGS for buffer overflow detection");
    }
    if (result.summary.relro.missing > 0) {
      lines.push("- Add `-Wl,-z,relro` to LDFLAGS for read-only relocations");
    }
    if (result.summary.bindnow.missing > 0) {
      lines.push("- Add `-Wl,-z,now` to LDFLAGS for immediate binding");
    }
  }

  return lines.join("\n");
}

function formatIssueType(type: string): string {
  switch (type) {
    case "pie":
      return "Position Independent Executable (PIE)";
    case "stackprotector":
      return "Stack Protector";
    case "fortify":
      return "Fortify Source";
    case "relro":
      return "RELRO (Read-Only Relocations)";
    case "bindnow":
      return "BINDNOW (Immediate Binding)";
    default:
      return type.toUpperCase();
  }
}

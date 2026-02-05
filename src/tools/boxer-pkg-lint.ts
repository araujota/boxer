import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";
import { getPackageFormat } from "../lima/images.js";
import { loadConfig } from "../config/vm-config.js";

export const boxerPkgLintSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  targetFile: z.string().min(1).describe("Path to package file (.deb, .rpm, .changes, or .spec)"),
  strict: z.boolean().default(false).describe("Treat warnings as errors"),
  autoInstall: z.boolean().default(true).describe("Auto-install linter if not present"),
  timeout: z.number().default(300_000).describe("Timeout in milliseconds"),
});

type BoxerPkgLintInput = z.infer<typeof boxerPkgLintSchema>;

/**
 * Unified package linting tool that delegates to lintian (deb) or rpmlint (rpm)
 * based on file extension and distro type
 */
export async function boxerPkgLint(input: BoxerPkgLintInput) {
  try {
    // Determine package format from file extension or VM distro
    const file = input.targetFile.toLowerCase();
    let format: "deb" | "rpm";

    if (file.endsWith(".deb") || file.endsWith(".changes") || file.endsWith(".dsc")) {
      format = "deb";
    } else if (file.endsWith(".rpm") || file.endsWith(".spec")) {
      format = "rpm";
    } else {
      // Fall back to VM distro type
      const config = await loadConfig(input.name);
      if (config) {
        format = getPackageFormat(config.distro);
      } else {
        throw new BoxerError(
          "Cannot determine package format from file extension. Use .deb/.changes for Debian or .rpm/.spec for RPM.",
          "UNKNOWN_PACKAGE_FORMAT"
        );
      }
    }

    if (format === "deb") {
      return await runLintian(input);
    } else {
      return await runRpmlint(input);
    }
  } catch (error) {
    return formatToolError(error);
  }
}

async function runLintian(input: BoxerPkgLintInput) {
  // Check if lintian is installed
  const checkResult = await limaShell(input.name, "which lintian", 10_000);
  if (checkResult.exitCode !== 0) {
    if (!input.autoInstall) {
      throw new BoxerError(
        "lintian is not installed. Set autoInstall=true to install it.",
        "LINTIAN_NOT_INSTALLED"
      );
    }

    const installResult = await limaShell(
      input.name,
      "sudo apt-get update -qq && sudo apt-get install -y -qq lintian",
      120_000
    );
    if (installResult.exitCode !== 0) {
      throw new BoxerError(
        "Failed to install lintian",
        "LINTIAN_INSTALL_FAILED",
        installResult.stderr
      );
    }
  }

  // Build lintian command
  const args = ["-I", "-i", "--color", "never"];
  if (input.strict) {
    args.push("--fail-on", "warning");
  }
  args.push(`'${input.targetFile}'`);

  const lintResult = await limaShell(
    input.name,
    `lintian ${args.join(" ")} 2>&1`,
    input.timeout
  );

  const rawOutput = lintResult.stdout + lintResult.stderr;
  const passed = lintResult.exitCode === 0;

  // Parse lintian output for counts
  const errorCount = (rawOutput.match(/^E:/gm) || []).length;
  const warningCount = (rawOutput.match(/^W:/gm) || []).length;
  const infoCount = (rawOutput.match(/^I:/gm) || []).length;

  const lines = [
    `## lintian Results: ${input.targetFile}`,
    "",
    `**Status:** ${passed ? "PASSED" : "FAILED"}`,
    `**Summary:** ${errorCount} error(s), ${warningCount} warning(s), ${infoCount} info`,
    "",
    "### Output",
    "```",
    rawOutput.trim() || "(no issues found)",
    "```",
  ];

  return {
    content: [
      {
        type: "text" as const,
        text: lines.join("\n"),
      },
    ],
    isError: !passed,
  };
}

async function runRpmlint(input: BoxerPkgLintInput) {
  // Check if rpmlint is installed
  const checkResult = await limaShell(input.name, "which rpmlint", 10_000);
  if (checkResult.exitCode !== 0) {
    if (!input.autoInstall) {
      throw new BoxerError(
        "rpmlint is not installed. Set autoInstall=true to install it.",
        "RPMLINT_NOT_INSTALLED"
      );
    }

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
  args.push(`'${input.targetFile}'`);

  const lintResult = await limaShell(
    input.name,
    `rpmlint ${args.join(" ")} 2>&1`,
    input.timeout
  );

  const rawOutput = lintResult.stdout + lintResult.stderr;

  // Parse rpmlint output for counts
  const errorCount = (rawOutput.match(/: E: /g) || []).length;
  const warningCount = (rawOutput.match(/: W: /g) || []).length;

  const passed = errorCount === 0 && (!input.strict || warningCount === 0);

  const lines = [
    `## rpmlint Results: ${input.targetFile}`,
    "",
    `**Status:** ${passed ? "PASSED" : "FAILED"}`,
    `**Summary:** ${errorCount} error(s), ${warningCount} warning(s)`,
    "",
    "### Output",
    "```",
    rawOutput.trim() || "(no issues found)",
    "```",
  ];

  return {
    content: [
      {
        type: "text" as const,
        text: lines.join("\n"),
      },
    ],
    isError: !passed,
  };
}

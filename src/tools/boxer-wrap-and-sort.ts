import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerWrapAndSortSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  projectDir: z.string().min(1).describe("Path to the Debian package source directory"),
  dryRun: z.boolean().default(false).describe("Show what would change without modifying files"),
  wrapAlways: z.boolean().default(true).describe("Wrap all fields (not just long ones)"),
  shortIndent: z.boolean().default(false).describe("Use short (one space) indentation"),
  sortBinaryPackages: z.boolean().default(true).describe("Sort binary packages in debian/control"),
  keepFirstParagraph: z.boolean().default(true).describe("Keep first paragraph of control file in original order"),
  noCleanup: z.boolean().default(false).describe("Do not remove trailing whitespace"),
  timeout: z.number().default(60_000).describe("Timeout in milliseconds"),
});

type BoxerWrapAndSortInput = z.infer<typeof boxerWrapAndSortSchema>;

export interface WrapAndSortResult {
  success: boolean;
  filesModified: string[];
  dryRunDiff?: string;
  message: string;
  rawOutput: string;
}

export async function boxerWrapAndSort(input: BoxerWrapAndSortInput) {
  try {
    // Check if wrap-and-sort is installed (part of devscripts)
    const checkResult = await limaShell(input.name, "which wrap-and-sort", 10_000);
    if (checkResult.exitCode !== 0) {
      // Try to install devscripts
      const installResult = await limaShell(
        input.name,
        "sudo apt-get update -qq && sudo apt-get install -y -qq devscripts",
        120_000
      );
      if (installResult.exitCode !== 0) {
        throw new BoxerError(
          "Failed to install devscripts (provides wrap-and-sort)",
          "WRAP_AND_SORT_INSTALL_FAILED",
          installResult.stderr
        );
      }
    }

    // Build wrap-and-sort command
    const args: string[] = [];

    if (input.dryRun) {
      args.push("--dry-run");
    }

    if (input.wrapAlways) {
      args.push("--wrap-always");
    }

    if (input.shortIndent) {
      args.push("--short-indent");
    }

    if (input.sortBinaryPackages) {
      args.push("--sort-binary-packages");
    }

    if (input.keepFirstParagraph) {
      args.push("--keep-first");
    }

    if (input.noCleanup) {
      args.push("--no-cleanup");
    }

    // For dry run, we'll show the diff
    let diffOutput = "";
    if (input.dryRun) {
      // Get current state of key files
      const beforeFiles = await getDebianFileContents(input.name, input.projectDir);

      // Run wrap-and-sort in dry-run mode
      const result = await limaShell(
        input.name,
        `cd "${input.projectDir}" && wrap-and-sort ${args.join(" ")} 2>&1`,
        input.timeout
      );

      const parsed = parseWrapAndSortOutput(result.stdout, result.stderr, result.exitCode, true);

      // If we want to show actual diff, we can parse it from output or generate
      diffOutput = result.stdout;

      return {
        content: [
          {
            type: "text" as const,
            text: formatWrapAndSortResult({ ...parsed, dryRunDiff: diffOutput }),
          },
        ],
      };
    }

    // Run wrap-and-sort for real
    const result = await limaShell(
      input.name,
      `cd "${input.projectDir}" && wrap-and-sort ${args.join(" ")} 2>&1`,
      input.timeout
    );

    const parsed = parseWrapAndSortOutput(result.stdout, result.stderr, result.exitCode, false);

    return {
      content: [
        {
          type: "text" as const,
          text: formatWrapAndSortResult(parsed),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

async function getDebianFileContents(
  vmName: string,
  projectDir: string
): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  const filesToCheck = ["debian/control", "debian/copyright", "debian/tests/control"];

  for (const file of filesToCheck) {
    const result = await limaShell(vmName, `cat "${projectDir}/${file}" 2>/dev/null`, 10_000);
    if (result.exitCode === 0) {
      files.set(file, result.stdout);
    }
  }

  return files;
}

function parseWrapAndSortOutput(
  stdout: string,
  stderr: string,
  exitCode: number,
  isDryRun: boolean
): WrapAndSortResult {
  const combined = `${stdout}\n${stderr}`.trim();

  // Extract modified files
  const filesModified: string[] = [];
  const fileMatches = combined.matchAll(/(?:Reformatting|Would reformat|Modified):\s*(\S+)/gi);
  for (const match of fileMatches) {
    filesModified.push(match[1]);
  }

  // Also check for common debian files mentioned
  if (combined.includes("control")) filesModified.push("debian/control");
  if (combined.includes("copyright")) filesModified.push("debian/copyright");
  if (combined.includes("tests/control")) filesModified.push("debian/tests/control");

  // Deduplicate
  const uniqueFiles = [...new Set(filesModified)];

  const success = exitCode === 0;
  let message: string;

  if (isDryRun) {
    if (uniqueFiles.length > 0) {
      message = `Would modify ${uniqueFiles.length} file(s)`;
    } else if (combined.length === 0 || combined.includes("No changes")) {
      message = "No changes needed - files are already formatted correctly";
    } else {
      message = "Dry run completed";
    }
  } else {
    if (success) {
      if (uniqueFiles.length > 0) {
        message = `Successfully formatted ${uniqueFiles.length} file(s)`;
      } else {
        message = "No changes needed - files were already formatted correctly";
      }
    } else {
      message = `wrap-and-sort failed with exit code ${exitCode}`;
    }
  }

  return {
    success,
    filesModified: uniqueFiles,
    message,
    rawOutput: combined,
  };
}

function formatWrapAndSortResult(result: WrapAndSortResult): string {
  const lines = [
    "## wrap-and-sort Results",
    "",
    `**Status:** ${result.success ? "Success" : "Failed"}`,
    `**Message:** ${result.message}`,
  ];

  if (result.filesModified.length > 0) {
    lines.push("", "### Files Modified");
    for (const file of result.filesModified) {
      lines.push(`- ${file}`);
    }
  }

  if (result.dryRunDiff) {
    lines.push("", "### Changes Preview", "```diff", result.dryRunDiff, "```");
  }

  if (!result.success && result.rawOutput) {
    lines.push("", "### Raw Output", "```", result.rawOutput, "```");
  }

  return lines.join("\n");
}

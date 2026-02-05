import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerUscanSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  projectDir: z.string().min(1).describe("Path to the Debian package source directory"),
  download: z.boolean().default(false).describe("Download the new upstream tarball if available"),
  destdir: z.string().optional().describe("Directory to download tarball to (defaults to parent of projectDir)"),
  timeout: z.number().default(120_000).describe("Timeout in milliseconds"),
  verbose: z.boolean().default(false).describe("Show verbose output"),
});

type BoxerUscanInput = z.infer<typeof boxerUscanSchema>;

export interface UscanResult {
  upstreamVersion: string | undefined;
  currentVersion: string | undefined;
  status: "up-to-date" | "newer-available" | "error" | "no-watch-file";
  downloadUrl: string | undefined;
  downloadedFile: string | undefined;
  message: string;
  rawOutput: string;
}

export async function boxerUscan(input: BoxerUscanInput) {
  try {
    // Check if uscan is installed
    const checkResult = await limaShell(input.name, "which uscan", 10_000);
    if (checkResult.exitCode !== 0) {
      // Try to install devscripts
      const installResult = await limaShell(
        input.name,
        "sudo apt-get update -qq && sudo apt-get install -y -qq devscripts",
        120_000
      );
      if (installResult.exitCode !== 0) {
        throw new BoxerError(
          "Failed to install devscripts (provides uscan)",
          "USCAN_INSTALL_FAILED",
          installResult.stderr
        );
      }
    }

    // Check for debian/watch file
    const watchCheck = await limaShell(
      input.name,
      `test -f "${input.projectDir}/debian/watch"`,
      10_000
    );
    if (watchCheck.exitCode !== 0) {
      return {
        content: [
          {
            type: "text" as const,
            text: formatUscanResult({
              upstreamVersion: undefined,
              currentVersion: undefined,
              status: "no-watch-file",
              downloadUrl: undefined,
              downloadedFile: undefined,
              message: "No debian/watch file found",
              rawOutput: "",
            }),
          },
        ],
      };
    }

    // Build uscan command
    const args: string[] = ["--no-conf"];
    if (input.verbose) args.push("--verbose");
    if (input.download) {
      args.push("--download");
      if (input.destdir) {
        args.push(`--destdir="${input.destdir}"`);
      }
    } else {
      args.push("--report");
    }

    const result = await limaShell(
      input.name,
      `cd "${input.projectDir}" && uscan ${args.join(" ")}`,
      input.timeout
    );

    const parsed = parseUscanOutput(result.stdout, result.stderr, result.exitCode);

    return {
      content: [
        {
          type: "text" as const,
          text: formatUscanResult(parsed),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

function parseUscanOutput(stdout: string, stderr: string, exitCode: number): UscanResult {
  const combined = `${stdout}\n${stderr}`;

  // Extract current version
  const currentMatch = combined.match(/Current version:\s*(\S+)/i);
  const currentVersion = currentMatch?.[1];

  // Extract upstream version
  const upstreamMatch = combined.match(/(?:Newest|Remote) version.*?:\s*(\S+)/i) ||
    combined.match(/upstream version\s*(\S+)/i);
  const upstreamVersion = upstreamMatch?.[1];

  // Extract download URL
  const urlMatch = combined.match(/(?:URL|Downloading):\s*(https?:\/\/\S+)/i);
  const downloadUrl = urlMatch?.[1];

  // Check for downloaded file
  const downloadedMatch = combined.match(/Successfully downloaded.*?(\S+\.(?:tar\.\w+|tgz|zip|orig\.tar\.\w+))/i);
  const downloadedFile = downloadedMatch?.[1];

  // Determine status
  let status: UscanResult["status"];
  let message: string;

  if (exitCode === 0) {
    if (combined.includes("Newest version") || combined.includes("up to date")) {
      status = "up-to-date";
      message = `Package is up to date${currentVersion ? ` (version ${currentVersion})` : ""}`;
    } else if (upstreamVersion && currentVersion && upstreamVersion !== currentVersion) {
      status = "newer-available";
      message = `Newer upstream version available: ${upstreamVersion} (current: ${currentVersion})`;
    } else if (downloadedFile) {
      status = "newer-available";
      message = `Downloaded new upstream: ${downloadedFile}`;
    } else {
      status = "up-to-date";
      message = "No newer version found";
    }
  } else {
    // Check for specific error conditions
    if (combined.includes("no matching hrefs") || combined.includes("Nothing to do")) {
      status = "up-to-date";
      message = "Up to date (no newer version found)";
    } else {
      status = "error";
      message = `uscan failed with exit code ${exitCode}`;
    }
  }

  return {
    upstreamVersion,
    currentVersion,
    status,
    downloadUrl,
    downloadedFile,
    message,
    rawOutput: combined.trim(),
  };
}

function formatUscanResult(result: UscanResult): string {
  const lines = [
    "## Upstream Version Check (uscan)",
    "",
    `**Status:** ${formatStatus(result.status)}`,
    `**Message:** ${result.message}`,
  ];

  if (result.currentVersion) {
    lines.push(`**Current Version:** ${result.currentVersion}`);
  }

  if (result.upstreamVersion) {
    lines.push(`**Upstream Version:** ${result.upstreamVersion}`);
  }

  if (result.downloadUrl) {
    lines.push(`**Download URL:** ${result.downloadUrl}`);
  }

  if (result.downloadedFile) {
    lines.push(`**Downloaded File:** ${result.downloadedFile}`);
  }

  if (result.rawOutput && result.status === "error") {
    lines.push("", "### Raw Output", "```", result.rawOutput, "```");
  }

  return lines.join("\n");
}

function formatStatus(status: UscanResult["status"]): string {
  switch (status) {
    case "up-to-date":
      return "Up to date";
    case "newer-available":
      return "Newer version available";
    case "no-watch-file":
      return "No watch file";
    case "error":
      return "Error";
  }
}

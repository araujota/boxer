import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";
import { checkDevscriptsInstalled, installDevscripts } from "../lint/dch-install.js";

export const boxerChangelogSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  projectDir: z.string().min(1).describe("Project directory inside the VM"),
  action: z.enum(["new-version", "append", "nmu", "backport", "finalize"]).describe(
    "Changelog action: new-version (dch --increment/--newversion), append (dch --append), nmu (dch --nmu), backport (dch --bpo), finalize (dch --release)"
  ),
  message: z.string().optional().describe("Changelog entry message (required for mutating actions)"),
  version: z.string().optional().describe("Specific version string for new-version action"),
  distribution: z.string().optional().describe("Target distribution (e.g. unstable, bookworm)"),
  urgency: z.enum(["low", "medium", "high", "critical", "emergency"]).optional().describe("Package urgency"),
  maintainer: z.string().optional().describe("Override maintainer name and email (format: 'Name <email>')"),
  autoInstall: z.boolean().default(true).describe("Auto-install devscripts if missing"),
  timeout: z.number().default(120_000).describe("Timeout in milliseconds"),
});

type BoxerChangelogInput = z.infer<typeof boxerChangelogSchema>;

export async function boxerChangelog(input: BoxerChangelogInput) {
  try {
    // Validate message requirement
    const mutatingActions = ["new-version", "append", "nmu", "backport"];
    if (mutatingActions.includes(input.action) && !input.message) {
      throw new BoxerError(
        `Message is required for action "${input.action}"`,
        "DCH_MESSAGE_REQUIRED"
      );
    }

    // Check/install devscripts
    const installed = await checkDevscriptsInstalled(input.name);
    if (!installed) {
      if (!input.autoInstall) {
        throw new BoxerError(
          "devscripts is not installed and autoInstall is disabled",
          "DCH_NOT_INSTALLED"
        );
      }
      const installResult = await installDevscripts(input.name);
      if (!installResult.success) {
        throw new BoxerError(
          "Failed to install devscripts",
          "DCH_INSTALL_FAILED",
          installResult.output
        );
      }
    }

    // Build env vars for maintainer override
    const envParts: string[] = [];
    if (input.maintainer) {
      const nameMatch = input.maintainer.match(/^(.+?)\s*<(.+)>$/);
      if (nameMatch) {
        envParts.push(`DEBFULLNAME='${nameMatch[1].trim()}'`);
        envParts.push(`DEBEMAIL='${nameMatch[2].trim()}'`);
      }
    }

    // Build dch command
    const dchArgs: string[] = [];

    switch (input.action) {
      case "new-version":
        if (input.version) {
          dchArgs.push(`--newversion '${input.version}'`);
        } else {
          dchArgs.push("--increment");
        }
        break;
      case "append":
        dchArgs.push("--append");
        break;
      case "nmu":
        dchArgs.push("--nmu");
        break;
      case "backport":
        dchArgs.push("--bpo");
        break;
      case "finalize":
        dchArgs.push("--release");
        break;
    }

    if (input.distribution && input.action !== "finalize") {
      dchArgs.push(`--distribution '${input.distribution}'`);
    }
    if (input.urgency) {
      dchArgs.push(`--urgency '${input.urgency}'`);
    }
    if (input.message) {
      // Escape single quotes in message
      const escapedMsg = input.message.replace(/'/g, "'\\''");
      dchArgs.push(`'${escapedMsg}'`);
    } else if (input.action === "finalize") {
      dchArgs.push("''");
    }

    const envPrefix = envParts.length > 0 ? envParts.join(" ") + " " : "";
    const cmd = `cd '${input.projectDir}' && ${envPrefix}dch ${dchArgs.join(" ")}`;

    const result = await limaShell(input.name, cmd, input.timeout);

    if (result.exitCode !== 0) {
      throw new BoxerError(
        "dch command failed",
        "DCH_COMMAND_FAILED",
        [result.stdout, result.stderr].filter(Boolean).join("\n")
      );
    }

    // Read back the updated changelog
    const readResult = await limaShell(
      input.name,
      `head -20 '${input.projectDir}/debian/changelog'`
    );

    const lines = [
      `## Changelog Updated`,
      `Action: ${input.action}`,
      "",
      "### Current changelog header:",
      "```",
      readResult.stdout.trim(),
      "```",
    ];

    return {
      content: [
        {
          type: "text" as const,
          text: lines.join("\n"),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

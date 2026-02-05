import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerRpmChangelogSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  specFile: z.string().min(1).describe("Path to the .spec file"),
  action: z.enum(["bump", "append"]).describe("Action: bump (increment version/release) or append (add entry)"),
  message: z.string().describe("Changelog message"),
  bumpType: z.enum(["version", "release"]).default("release").describe("What to bump for 'bump' action"),
  newVersion: z.string().optional().describe("Specific new version (for version bump)"),
  author: z.string().optional().describe("Author override (default: from git config or USER env)"),
  timeout: z.number().default(60_000).describe("Timeout in milliseconds"),
});

type BoxerRpmChangelogInput = z.infer<typeof boxerRpmChangelogSchema>;

export async function boxerRpmChangelog(input: BoxerRpmChangelogInput) {
  try {
    // Check if rpmdevtools is installed
    const checkResult = await limaShell(input.name, "which rpmdev-bumpspec", 10_000);
    if (checkResult.exitCode !== 0) {
      // Try to install rpmdevtools
      const installResult = await limaShell(
        input.name,
        "sudo dnf install -y rpmdevtools || sudo yum install -y rpmdevtools",
        120_000
      );
      if (installResult.exitCode !== 0) {
        throw new BoxerError(
          "Failed to install rpmdevtools (needed for rpmdev-bumpspec)",
          "RPMDEVTOOLS_INSTALL_FAILED",
          installResult.stderr
        );
      }
    }

    // Determine author
    let author = input.author;
    if (!author) {
      // Try git config, then USER env
      const gitNameResult = await limaShell(input.name, "git config user.name", 5_000);
      const gitEmailResult = await limaShell(input.name, "git config user.email", 5_000);

      if (gitNameResult.exitCode === 0 && gitEmailResult.exitCode === 0) {
        const name = gitNameResult.stdout.trim();
        const email = gitEmailResult.stdout.trim();
        if (name && email) {
          author = `${name} <${email}>`;
        }
      }

      if (!author) {
        const userResult = await limaShell(input.name, "echo $USER", 5_000);
        author = userResult.stdout.trim() || "Unknown";
      }
    }

    let command: string;
    const escapedMessage = input.message.replace(/'/g, "'\\''");

    if (input.action === "bump") {
      // Use rpmdev-bumpspec for bumping
      const args: string[] = [];

      if (input.bumpType === "version" && input.newVersion) {
        args.push(`--new='${input.newVersion}'`);
      }

      args.push(`--comment='${escapedMessage}'`);
      args.push(`--userstring='${author}'`);
      args.push(`'${input.specFile}'`);

      command = `rpmdev-bumpspec ${args.join(" ")}`;
    } else {
      // For append, we need to manually add a changelog entry
      // This is more complex - we'll use sed to insert after %changelog
      const date = await limaShell(input.name, "date '+%a %b %d %Y'", 5_000);
      const dateStr = date.stdout.trim();

      // Get current version-release from spec
      const versionResult = await limaShell(
        input.name,
        `grep -E '^(Version|Release):' '${input.specFile}' | head -2`,
        10_000
      );
      const versionMatch = versionResult.stdout.match(/Version:\s*(\S+)/);
      const releaseMatch = versionResult.stdout.match(/Release:\s*(\S+)/);
      const version = versionMatch?.[1] || "0.0.0";
      const release = releaseMatch?.[1]?.replace(/%.*/, "1") || "1";

      const changelogEntry = `* ${dateStr} ${author} - ${version}-${release}\\n- ${escapedMessage}`;

      // Insert the entry after %changelog line
      command = `sed -i '/^%changelog/a ${changelogEntry}' '${input.specFile}'`;
    }

    const result = await limaShell(input.name, command, input.timeout);

    if (result.exitCode !== 0) {
      throw new BoxerError(
        `Failed to update changelog: ${result.stderr}`,
        "BUMPSPEC_FAILED",
        result.stderr
      );
    }

    // Read back the changelog to show the result
    const readResult = await limaShell(
      input.name,
      `sed -n '/%changelog/,/^%/p' '${input.specFile}' | head -20`,
      10_000
    );

    const lines = [
      `## Changelog Updated: ${input.specFile}`,
      "",
      `**Action:** ${input.action}`,
      `**Author:** ${author}`,
      "",
      "### Recent Changelog Entries",
      "```",
      readResult.stdout.trim() || "(empty)",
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

import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";
import { getPackageFormat } from "../lima/images.js";
import { loadConfig } from "../config/vm-config.js";

export const boxerRepoSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  action: z.enum([
    "add-ppa",       // Ubuntu/Debian PPA
    "add-source",    // Custom apt/yum source
    "add-key",       // GPG key
    "add-copr",      // Fedora COPR repo
    "enable-repo",   // Enable existing repo (dnf/yum)
    "disable-repo",  // Disable existing repo (dnf/yum)
    "list",          // List repositories
    "remove",        // Remove repository
  ]).describe(
    "Repository action"
  ),
  ppa: z.string().optional().describe("PPA name for add-ppa (e.g. 'ppa:user/repo')"),
  copr: z.string().optional().describe("COPR repo for add-copr (e.g. 'user/project')"),
  repoId: z.string().optional().describe("Repository ID for enable-repo/disable-repo (dnf/yum)"),
  sourceSpec: z.string().optional().describe("Source specification (apt line or yum baseurl)"),
  sourceName: z.string().optional().describe("Source file name (without extension)"),
  keyUrl: z.string().optional().describe("URL to GPG key for add-key"),
  keyId: z.string().optional().describe("GPG key ID for add-key via keyserver"),
});

type BoxerRepoInput = z.infer<typeof boxerRepoSchema>;

export async function boxerRepo(input: BoxerRepoInput) {
  try {
    // Determine package format from VM config
    const config = await loadConfig(input.name);
    const format = config ? getPackageFormat(config.distro) : "deb";

    switch (input.action) {
      case "add-ppa": {
        if (format !== "deb") {
          throw new BoxerError("add-ppa is only available on Debian/Ubuntu systems", "INVALID_ACTION");
        }
        if (!input.ppa) {
          throw new BoxerError("ppa is required for add-ppa action", "INVALID_INPUT");
        }

        // Ensure software-properties-common is installed
        await limaShell(
          input.name,
          "sudo apt-get update -qq && sudo apt-get install -y -qq software-properties-common",
          300_000
        );

        const result = await limaShell(
          input.name,
          `sudo add-apt-repository -y '${input.ppa}' && sudo apt-get update -qq`,
          120_000
        );

        return {
          content: [
            {
              type: "text" as const,
              text: `PPA "${input.ppa}" added successfully.\n\n${result.stdout}`,
            },
          ],
        };
      }

      case "add-copr": {
        if (format !== "rpm") {
          throw new BoxerError("add-copr is only available on Fedora/RHEL systems", "INVALID_ACTION");
        }
        if (!input.copr) {
          throw new BoxerError("copr is required for add-copr action", "INVALID_INPUT");
        }

        // Enable COPR repo
        const result = await limaShell(
          input.name,
          `sudo dnf copr enable -y '${input.copr}'`,
          120_000
        );

        if (result.exitCode !== 0) {
          // Try installing dnf-plugins-core first
          await limaShell(input.name, "sudo dnf install -y dnf-plugins-core", 120_000);
          const retryResult = await limaShell(
            input.name,
            `sudo dnf copr enable -y '${input.copr}'`,
            120_000
          );
          if (retryResult.exitCode !== 0) {
            return {
              content: [
                {
                  type: "text" as const,
                  text: `Failed to enable COPR "${input.copr}": ${retryResult.stderr}`,
                },
              ],
              isError: true as const,
            };
          }
        }

        return {
          content: [
            {
              type: "text" as const,
              text: `COPR "${input.copr}" enabled successfully.\n\n${result.stdout}`,
            },
          ],
        };
      }

      case "enable-repo": {
        if (format !== "rpm") {
          throw new BoxerError("enable-repo is only available on RPM-based systems", "INVALID_ACTION");
        }
        if (!input.repoId) {
          throw new BoxerError("repoId is required for enable-repo action", "INVALID_INPUT");
        }

        const result = await limaShell(
          input.name,
          `sudo dnf config-manager --set-enabled '${input.repoId}' || sudo yum-config-manager --enable '${input.repoId}'`,
          60_000
        );

        return {
          content: [
            {
              type: "text" as const,
              text: `Repository "${input.repoId}" enabled.\n\n${result.stdout}`,
            },
          ],
        };
      }

      case "disable-repo": {
        if (format !== "rpm") {
          throw new BoxerError("disable-repo is only available on RPM-based systems", "INVALID_ACTION");
        }
        if (!input.repoId) {
          throw new BoxerError("repoId is required for disable-repo action", "INVALID_INPUT");
        }

        const result = await limaShell(
          input.name,
          `sudo dnf config-manager --set-disabled '${input.repoId}' || sudo yum-config-manager --disable '${input.repoId}'`,
          60_000
        );

        return {
          content: [
            {
              type: "text" as const,
              text: `Repository "${input.repoId}" disabled.\n\n${result.stdout}`,
            },
          ],
        };
      }

      case "add-source": {
        if (!input.sourceSpec || !input.sourceName) {
          throw new BoxerError(
            "sourceSpec and sourceName are required for add-source action",
            "INVALID_INPUT"
          );
        }

        if (format === "rpm") {
          // Create a yum/dnf repo file
          const repoContent = `[${input.sourceName}]
name=${input.sourceName}
baseurl=${input.sourceSpec}
enabled=1
gpgcheck=0
`;
          const result = await limaShell(
            input.name,
            `echo '${repoContent.replace(/'/g, "'\\''")}' | sudo tee /etc/yum.repos.d/${input.sourceName}.repo`,
            60_000
          );

          return {
            content: [
              {
                type: "text" as const,
                text: `Repository "${input.sourceName}" added to /etc/yum.repos.d/${input.sourceName}.repo\n\n${result.stdout}`,
              },
            ],
          };
        } else {
          // Debian/Ubuntu apt source
          const result = await limaShell(
            input.name,
            `echo '${input.sourceSpec.replace(/'/g, "'\\''")}' | sudo tee /etc/apt/sources.list.d/${input.sourceName}.list && sudo apt-get update -qq`,
            120_000
          );

          return {
            content: [
              {
                type: "text" as const,
                text: `Source "${input.sourceName}" added:\n${input.sourceSpec}\n\n${result.stdout}`,
              },
            ],
          };
        }
      }

      case "add-key": {
        if (!input.keyUrl && !input.keyId) {
          throw new BoxerError(
            "keyUrl or keyId is required for add-key action",
            "INVALID_INPUT"
          );
        }

        let result;
        if (format === "rpm") {
          // Import GPG key for rpm
          if (input.keyUrl) {
            result = await limaShell(
              input.name,
              `sudo rpm --import '${input.keyUrl}'`,
              60_000
            );
          } else {
            // For keyId, try to fetch from keyserver
            result = await limaShell(
              input.name,
              `gpg --keyserver keyserver.ubuntu.com --recv-keys '${input.keyId}' && gpg --export --armor '${input.keyId}' | sudo rpm --import -`,
              60_000
            );
          }
        } else {
          // Debian/Ubuntu GPG key
          if (input.keyUrl) {
            const keyName = input.sourceName ?? "boxer-custom";
            result = await limaShell(
              input.name,
              `curl -fsSL '${input.keyUrl}' | sudo gpg --dearmor -o /etc/apt/keyrings/${keyName}.gpg`,
              60_000
            );
          } else {
            result = await limaShell(
              input.name,
              `sudo apt-key adv --keyserver keyserver.ubuntu.com --recv-keys '${input.keyId}'`,
              60_000
            );
          }
        }

        if (result.exitCode !== 0) {
          return {
            content: [
              {
                type: "text" as const,
                text: `Failed to add key: ${result.stderr}`,
              },
            ],
            isError: true as const,
          };
        }

        return {
          content: [
            {
              type: "text" as const,
              text: `GPG key added successfully.`,
            },
          ],
        };
      }

      case "list": {
        if (format === "rpm") {
          const [repolistResult, repoFilesResult] = await Promise.all([
            limaShell(input.name, "dnf repolist --all 2>/dev/null || yum repolist all 2>/dev/null"),
            limaShell(
              input.name,
              "for f in /etc/yum.repos.d/*.repo 2>/dev/null; do echo \"--- $f ---\"; cat \"$f\" 2>/dev/null | head -20; echo; done"
            ),
          ]);

          return {
            content: [
              {
                type: "text" as const,
                text: [
                  "## DNF/YUM Repositories",
                  "",
                  "### Repository List",
                  "```",
                  repolistResult.stdout.trim() || "(unable to list)",
                  "```",
                  "",
                  "### /etc/yum.repos.d/",
                  "```",
                  repoFilesResult.stdout.trim() || "(empty)",
                  "```",
                ].join("\n"),
              },
            ],
          };
        } else {
          const [sourcesResult, sourcesDResult] = await Promise.all([
            limaShell(input.name, "cat /etc/apt/sources.list 2>/dev/null || echo ''"),
            limaShell(
              input.name,
              "for f in /etc/apt/sources.list.d/*.list /etc/apt/sources.list.d/*.sources 2>/dev/null; do echo \"--- $f ---\"; cat \"$f\" 2>/dev/null; echo; done"
            ),
          ]);

          return {
            content: [
              {
                type: "text" as const,
                text: [
                  "## APT Sources",
                  "",
                  "### /etc/apt/sources.list",
                  "```",
                  sourcesResult.stdout.trim(),
                  "```",
                  "",
                  "### /etc/apt/sources.list.d/",
                  "```",
                  sourcesDResult.stdout.trim() || "(empty)",
                  "```",
                ].join("\n"),
              },
            ],
          };
        }
      }

      case "remove": {
        if (!input.sourceName) {
          throw new BoxerError(
            "sourceName is required for remove action",
            "INVALID_INPUT"
          );
        }

        if (format === "rpm") {
          await limaShell(
            input.name,
            `sudo rm -f /etc/yum.repos.d/${input.sourceName}.repo`,
            60_000
          );
        } else {
          await limaShell(
            input.name,
            `sudo rm -f /etc/apt/sources.list.d/${input.sourceName}.list /etc/apt/sources.list.d/${input.sourceName}.sources && sudo apt-get update -qq`,
            120_000
          );
        }

        return {
          content: [
            {
              type: "text" as const,
              text: `Source "${input.sourceName}" removed.`,
            },
          ],
        };
      }
    }
  } catch (error) {
    return formatToolError(error);
  }
}

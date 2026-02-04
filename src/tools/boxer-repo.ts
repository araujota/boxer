import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerRepoSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  action: z.enum(["add-ppa", "add-source", "add-key", "list", "remove"]).describe(
    "Repository action: add-ppa, add-source, add-key, list, or remove"
  ),
  ppa: z.string().optional().describe("PPA name for add-ppa (e.g. 'ppa:user/repo')"),
  sourceSpec: z.string().optional().describe("APT source line for add-source (e.g. 'deb http://... stable main')"),
  sourceName: z.string().optional().describe("Source file name for add-source/remove (without .list extension)"),
  keyUrl: z.string().optional().describe("URL to GPG key for add-key"),
  keyId: z.string().optional().describe("GPG key ID for add-key via keyserver"),
});

type BoxerRepoInput = z.infer<typeof boxerRepoSchema>;

export async function boxerRepo(input: BoxerRepoInput) {
  try {
    switch (input.action) {
      case "add-ppa": {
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

      case "add-source": {
        if (!input.sourceSpec || !input.sourceName) {
          throw new BoxerError(
            "sourceSpec and sourceName are required for add-source action",
            "INVALID_INPUT"
          );
        }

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

      case "add-key": {
        if (!input.keyUrl && !input.keyId) {
          throw new BoxerError(
            "keyUrl or keyId is required for add-key action",
            "INVALID_INPUT"
          );
        }

        let result;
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

      case "remove": {
        if (!input.sourceName) {
          throw new BoxerError(
            "sourceName is required for remove action",
            "INVALID_INPUT"
          );
        }

        await limaShell(
          input.name,
          `sudo rm -f /etc/apt/sources.list.d/${input.sourceName}.list /etc/apt/sources.list.d/${input.sourceName}.sources && sudo apt-get update -qq`,
          120_000
        );

        return {
          content: [
            {
              type: "text" as const,
              text: `Source "${input.sourceName}" removed and apt updated.`,
            },
          ],
        };
      }
    }
  } catch (error) {
    return formatToolError(error);
  }
}

import { z } from "zod";
import { limaCopy, limaShell } from "../lima/commands.js";
import { basename } from "path";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerInstallPackageSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  debPath: z.string().min(1).describe("Host path to the .deb file or directory containing .deb files"),
  fixDeps: z.boolean().default(true).describe("Run apt-get install -f after dpkg to fix dependencies"),
  binaryPackage: z.string().optional().describe("Find and install a specific binary package by name pattern"),
  listOnly: z.boolean().default(false).describe("Only list .deb files in the directory without installing"),
});

type BoxerInstallPackageInput = z.infer<typeof boxerInstallPackageSchema>;

export async function boxerInstallPackage(input: BoxerInstallPackageInput) {
  try {
    // List-only mode: show .deb files in directory
    if (input.listOnly) {
      const result = await limaShell(
        input.name,
        `find '${input.debPath}' -maxdepth 1 -name '*.deb' -printf '%f\\n' 2>/dev/null | sort`
      );
      const files = result.stdout.trim();
      return {
        content: [
          {
            type: "text" as const,
            text: files
              ? `## .deb files in ${input.debPath}:\n\n${files}`
              : `No .deb files found in ${input.debPath}`,
          },
        ],
      };
    }

    // Binary package mode: find matching .deb by name pattern
    if (input.binaryPackage) {
      const dir = input.debPath;
      const findResult = await limaShell(
        input.name,
        `find '${dir}' -maxdepth 1 -name '${input.binaryPackage}_*.deb' | head -1`
      );
      const matchedPath = findResult.stdout.trim();
      if (!matchedPath) {
        throw new BoxerError(
          `No .deb file matching "${input.binaryPackage}" found in ${dir}`,
          "BINARY_PKG_NOT_FOUND"
        );
      }

      // Install the matched deb directly (it's already in the VM)
      const installResult = await limaShell(
        input.name,
        `sudo dpkg -i '${matchedPath}'`
      );

      let fixDepsOutput = "";
      if (input.fixDeps && installResult.exitCode !== 0) {
        const fixResult = await limaShell(
          input.name,
          "sudo apt-get install -f -y -qq"
        );
        fixDepsOutput = fixResult.stdout + fixResult.stderr;
      }

      const output = [installResult.stdout, installResult.stderr, fixDepsOutput]
        .filter(Boolean)
        .join("\n");

      return {
        content: [
          {
            type: "text" as const,
            text: `Package "${basename(matchedPath)}" installed on VM "${input.name}".\n\n${output}`,
          },
        ],
      };
    }

    // Standard mode: copy and install
    const filename = basename(input.debPath);
    const guestPath = `/tmp/${filename}`;

    await limaCopy(input.name, input.debPath, guestPath);

    const installResult = await limaShell(
      input.name,
      `sudo dpkg -i ${guestPath}`
    );

    let fixDepsOutput = "";
    if (input.fixDeps && installResult.exitCode !== 0) {
      const fixResult = await limaShell(
        input.name,
        "sudo apt-get install -f -y -qq"
      );
      fixDepsOutput = fixResult.stdout + fixResult.stderr;
    }

    const output = [installResult.stdout, installResult.stderr, fixDepsOutput]
      .filter(Boolean)
      .join("\n");

    if (installResult.exitCode !== 0 && !input.fixDeps) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Package installation failed (exit code ${installResult.exitCode}):\n\n${output}`,
          },
        ],
        isError: true as const,
      };
    }

    // Verify installation
    const verifyResult = await limaShell(
      input.name,
      `dpkg -s $(dpkg-deb --show --showformat='\${Package}' ${guestPath}) 2>/dev/null | head -5`
    );

    return {
      content: [
        {
          type: "text" as const,
          text: `Package "${filename}" installed on VM "${input.name}".\n\n${verifyResult.stdout || output}`,
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

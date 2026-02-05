import { z } from "zod";
import { limaCopy, limaShell } from "../lima/commands.js";
import { basename } from "path";
import { formatToolError, BoxerError } from "../utils/errors.js";
import { getPackageFormat } from "../lima/images.js";
import { loadConfig } from "../config/vm-config.js";

export const boxerInstallPackageSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  debPath: z.string().min(1).describe("Host path to the .deb or .rpm file or directory containing package files"),
  fixDeps: z.boolean().default(true).describe("Run dependency fix after install (apt-get install -f for deb, dnf install for rpm)"),
  binaryPackage: z.string().optional().describe("Find and install a specific binary package by name pattern"),
  listOnly: z.boolean().default(false).describe("Only list package files in the directory without installing"),
});

type BoxerInstallPackageInput = z.infer<typeof boxerInstallPackageSchema>;

export async function boxerInstallPackage(input: BoxerInstallPackageInput) {
  try {
    // Determine package format from VM config or file extension
    const config = await loadConfig(input.name);
    const vmFormat = config ? getPackageFormat(config.distro) : "deb";

    // Detect format from path
    const pathLower = input.debPath.toLowerCase();
    let format: "deb" | "rpm" = vmFormat;
    if (pathLower.endsWith(".deb")) {
      format = "deb";
    } else if (pathLower.endsWith(".rpm")) {
      format = "rpm";
    }

    const fileExt = format === "rpm" ? ".rpm" : ".deb";
    const filePattern = format === "rpm" ? "*.rpm" : "*.deb";

    // List-only mode: show package files in directory
    if (input.listOnly) {
      const result = await limaShell(
        input.name,
        `find '${input.debPath}' -maxdepth 1 -name '${filePattern}' -printf '%f\\n' 2>/dev/null | sort`
      );
      const files = result.stdout.trim();
      return {
        content: [
          {
            type: "text" as const,
            text: files
              ? `## ${fileExt} files in ${input.debPath}:\n\n${files}`
              : `No ${fileExt} files found in ${input.debPath}`,
          },
        ],
      };
    }

    // Binary package mode: find matching package by name pattern
    if (input.binaryPackage) {
      const dir = input.debPath;
      const findResult = await limaShell(
        input.name,
        `find '${dir}' -maxdepth 1 -name '${input.binaryPackage}_*${fileExt}' -o -name '${input.binaryPackage}-*${fileExt}' | head -1`
      );
      const matchedPath = findResult.stdout.trim();
      if (!matchedPath) {
        throw new BoxerError(
          `No ${fileExt} file matching "${input.binaryPackage}" found in ${dir}`,
          "BINARY_PKG_NOT_FOUND"
        );
      }

      // Install the matched package directly (it's already in the VM)
      const installResult = format === "rpm"
        ? await limaShell(input.name, `sudo dnf install -y '${matchedPath}' || sudo rpm -Uvh '${matchedPath}'`)
        : await limaShell(input.name, `sudo dpkg -i '${matchedPath}'`);

      let fixDepsOutput = "";
      if (input.fixDeps && installResult.exitCode !== 0) {
        if (format === "rpm") {
          const fixResult = await limaShell(input.name, "sudo dnf install -y --best --allowerasing");
          fixDepsOutput = fixResult.stdout + fixResult.stderr;
        } else {
          const fixResult = await limaShell(input.name, "sudo apt-get install -f -y -qq");
          fixDepsOutput = fixResult.stdout + fixResult.stderr;
        }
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

    let installResult;
    if (format === "rpm") {
      // For RPM, prefer dnf as it handles deps, fallback to rpm
      installResult = await limaShell(
        input.name,
        `sudo dnf install -y ${guestPath} || sudo rpm -Uvh ${guestPath}`
      );
    } else {
      installResult = await limaShell(
        input.name,
        `sudo dpkg -i ${guestPath}`
      );
    }

    let fixDepsOutput = "";
    if (input.fixDeps && installResult.exitCode !== 0) {
      if (format === "rpm") {
        const fixResult = await limaShell(
          input.name,
          "sudo dnf install -y --best --allowerasing"
        );
        fixDepsOutput = fixResult.stdout + fixResult.stderr;
      } else {
        const fixResult = await limaShell(
          input.name,
          "sudo apt-get install -f -y -qq"
        );
        fixDepsOutput = fixResult.stdout + fixResult.stderr;
      }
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
    let verifyResult;
    if (format === "rpm") {
      const pkgName = await limaShell(
        input.name,
        `rpm -qp --queryformat '%{NAME}' ${guestPath} 2>/dev/null`
      );
      verifyResult = await limaShell(
        input.name,
        `rpm -qi ${pkgName.stdout.trim()} 2>/dev/null | head -10`
      );
    } else {
      verifyResult = await limaShell(
        input.name,
        `dpkg -s $(dpkg-deb --show --showformat='\${Package}' ${guestPath}) 2>/dev/null | head -5`
      );
    }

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

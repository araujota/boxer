import { z } from "zod";
import { detectProject } from "../detect/project-detector.js";
import { formatToolError } from "../utils/errors.js";

export const boxerDetectSchema = z.object({
  projectDir: z.string().min(1).describe("Path to the project directory to analyze"),
});

type BoxerDetectInput = z.infer<typeof boxerDetectSchema>;

export async function boxerDetect(input: BoxerDetectInput) {
  try {
    const profile = await detectProject(input.projectDir);

    const lines = [
      `## Project: ${profile.debian.packageName}`,
      `- Type: ${profile.projectType}`,
      `- Version: ${profile.debian.version ?? "unknown"}`,
      `- Distribution: ${profile.debian.distribution ?? "unknown"}`,
      `- Architecture: ${profile.debian.architecture}`,
      `- Binary packages: ${profile.debian.binaryPackages.join(", ") || "none"}`,
      `- Build-Depends: ${profile.debian.buildDepends.join(", ") || "none"}`,
      `- Depends: ${profile.debian.depends.join(", ") || "none"}`,
      `- Detected services: ${profile.services.map((s) => s.serviceName).join(", ") || "none"}`,
      `- Primary service: ${profile.primaryService ?? "none"}`,
      `- Build command: ${profile.buildCommand}`,
      `- Build system: ${profile.buildSystem ?? "unknown"}`,
      `- Source format: ${profile.sourceFormat ?? "unknown"}`,
    ];

    if (profile.dhAddons && profile.dhAddons.length > 0) {
      lines.push(`- dh addons: ${profile.dhAddons.join(", ")}`);
    }
    if (profile.overrideTargets && profile.overrideTargets.length > 0) {
      lines.push(`- Override targets: ${profile.overrideTargets.join(", ")}`);
    }
    if (profile.hasTests !== undefined) {
      lines.push(`- Has tests: ${profile.hasTests ? "yes" : "no"}`);
    }
    if (profile.gbpDetected) {
      lines.push(`- git-buildpackage: detected`);
    }
    if (profile.isQuilt) {
      lines.push(`- Quilt patches: ${profile.patchCount ?? 0}`);
    }
    if (profile.debian.maintainerScripts.length > 0) {
      lines.push(
        `- Maintainer scripts: ${profile.debian.maintainerScripts.map((s) => s.type).join(", ")}`
      );
    }
    if (profile.debian.changelog && profile.debian.changelog.length > 0) {
      lines.push(`- Changelog entries: ${profile.debian.changelog.length}`);
    }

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

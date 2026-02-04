import { stat } from "fs/promises";
import { BoxerError } from "../utils/errors.js";
import { analyzeDebianProject } from "./debian-analyzer.js";
import { analyzeDebianRules } from "./rules-analyzer.js";
import { detectGbp } from "./gbp-detector.js";
import { detectQuiltFormat } from "./quilt-detector.js";
import type { ProjectProfile } from "../sync/types.js";

export async function detectProject(projectDir: string): Promise<ProjectProfile> {
  try {
    const dirStat = await stat(projectDir);
    if (!dirStat.isDirectory()) {
      throw new BoxerError(
        `"${projectDir}" is not a directory`,
        "PROJECT_DIR_NOT_FOUND"
      );
    }
  } catch (error) {
    if (error instanceof BoxerError) throw error;
    throw new BoxerError(
      `Project directory not found: ${projectDir}`,
      "PROJECT_DIR_NOT_FOUND"
    );
  }

  // Try Debian project detection
  try {
    const { debian, services } = await analyzeDebianProject(projectDir);

    // Run additional detection in parallel
    const [rulesAnalysis, gbpProfile, quiltProfile] = await Promise.all([
      analyzeDebianRules(projectDir),
      detectGbp(projectDir),
      detectQuiltFormat(projectDir),
    ]);

    // Derive build command from detection results
    let buildCommand = "dpkg-buildpackage -us -uc";

    if (gbpProfile.isGbpProject) {
      buildCommand = gbpProfile.buildCommand;
    } else if (
      rulesAnalysis?.buildSystem === "dh-cmake" ||
      rulesAnalysis?.buildSystem === "dh-meson"
    ) {
      buildCommand = "dpkg-buildpackage -us -uc -j$(nproc)";
    }

    return {
      projectType: "debian",
      projectDir,
      debian,
      services,
      primaryService: services.length > 0 ? services[0].serviceName : undefined,
      buildCommand,
      buildOutputPattern: "../*.changes",
      detectedAt: new Date(),
      buildSystem: rulesAnalysis?.buildSystem,
      dhAddons: rulesAnalysis?.dhAddons,
      overrideTargets: rulesAnalysis?.overrideTargets,
      hasTests: rulesAnalysis?.hasTests,
      gbpDetected: gbpProfile.isGbpProject,
      sourceFormat: quiltProfile.sourceFormat,
      isQuilt: quiltProfile.isQuilt,
      patchCount: quiltProfile.patchCount,
    };
  } catch (error) {
    if (error instanceof BoxerError && error.code === "NOT_DEBIAN_PROJECT") {
      throw new BoxerError(
        `No supported project type detected in ${projectDir}`,
        "UNSUPPORTED_PROJECT"
      );
    }
    throw error;
  }
}

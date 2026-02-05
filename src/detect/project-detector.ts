import { stat, readFile } from "fs/promises";
import path from "path";
import { BoxerError } from "../utils/errors.js";
import { analyzeDebianProject } from "./debian-analyzer.js";
import { analyzeDebianRules } from "./rules-analyzer.js";
import { detectGbp } from "./gbp-detector.js";
import { detectQuiltFormat } from "./quilt-detector.js";
import { findSpecFile, analyzeRpmProject, detectRpmTestsFromMetadata } from "./rpm-analyzer.js";
import type { ProjectProfile, DebianProjectProfile, RpmProjectProfile } from "../sync/types.js";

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

  // Try RPM detection first (spec files are more specific indicators)
  const specFile = await findSpecFile(projectDir);
  if (specFile) {
    try {
      const { rpm, services } = await analyzeRpmProject(projectDir);

      // Read spec content for test detection
      let hasTests = false;
      try {
        const specContent = await readFile(specFile, "utf-8");
        hasTests = detectRpmTestsFromMetadata(rpm, specContent);
      } catch {
        // Can't read spec file for test detection
      }

      const profile: RpmProjectProfile = {
        projectType: "rpm",
        projectDir,
        rpm,
        services,
        primaryService: services.length > 0 ? services[0].serviceName : undefined,
        buildCommand: `rpmbuild -ba ${path.basename(specFile)}`,
        buildOutputPattern: "~/rpmbuild/RPMS/**/*.rpm",
        detectedAt: new Date(),
        hasTests,
      };

      return profile;
    } catch (error) {
      // RPM detection failed, continue to try Debian
      if (!(error instanceof BoxerError && error.code === "NOT_RPM_PROJECT")) {
        throw error;
      }
    }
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

    const profile: DebianProjectProfile = {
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

    return profile;
  } catch (error) {
    if (error instanceof BoxerError && error.code === "NOT_DEBIAN_PROJECT") {
      throw new BoxerError(
        `No supported project type detected in ${projectDir}. Expected debian/control or *.spec file.`,
        "UNSUPPORTED_PROJECT"
      );
    }
    throw error;
  }
}

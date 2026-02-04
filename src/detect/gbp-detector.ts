import { readFile } from "fs/promises";
import { join } from "path";
import { exec } from "../utils/exec.js";

export interface GbpProfile {
  isGbpProject: boolean;
  hasPristineTar: boolean;
  hasUpstreamBranch: boolean;
  hasGbpConf: boolean;
  buildCommand: string;
}

export async function detectGbp(projectDir: string): Promise<GbpProfile> {
  const profile: GbpProfile = {
    isGbpProject: false,
    hasPristineTar: false,
    hasUpstreamBranch: false,
    hasGbpConf: false,
    buildCommand: "dpkg-buildpackage -us -uc",
  };

  // Check for gbp.conf
  const confPaths = [
    join(projectDir, ".gbp.conf"),
    join(projectDir, "debian", "gbp.conf"),
  ];

  for (const confPath of confPaths) {
    try {
      await readFile(confPath, "utf-8");
      profile.hasGbpConf = true;
      break;
    } catch {
      // not found
    }
  }

  // Check git branches for pristine-tar and upstream
  try {
    const branchResult = await exec("git", ["-C", projectDir, "branch", "-a"], {
      timeout: 10_000,
    });
    if (branchResult.exitCode === 0) {
      const branches = branchResult.stdout;
      profile.hasPristineTar = /pristine-tar/.test(branches);
      profile.hasUpstreamBranch = /\bupstream\b/.test(branches);
    }
  } catch {
    // not a git repo or git not available
  }

  profile.isGbpProject =
    profile.hasGbpConf || (profile.hasPristineTar && profile.hasUpstreamBranch);

  if (profile.isGbpProject) {
    profile.buildCommand = "gbp buildpackage --git-ignore-new -us -uc";
  }

  return profile;
}

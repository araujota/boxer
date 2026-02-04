import { readFile } from "fs/promises";
import { join } from "path";

export type BuildSystem =
  | "dh-default"
  | "dh-cmake"
  | "dh-meson"
  | "dh-python"
  | "dh-golang"
  | "dh-autotools"
  | "dh-makefile"
  | "cdbs"
  | "raw-make"
  | "unknown";

export interface RulesAnalysis {
  buildSystem: BuildSystem;
  dhCompatLevel?: number;
  dhAddons: string[];
  overrideTargets: string[];
  hasTests: boolean;
  rawContent: string;
}

export async function analyzeDebianRules(
  projectDir: string
): Promise<RulesAnalysis | undefined> {
  let rawContent: string;
  try {
    rawContent = await readFile(join(projectDir, "debian", "rules"), "utf-8");
  } catch {
    return undefined;
  }

  const buildSystem = detectBuildSystem(rawContent);
  const dhAddons = extractDhAddons(rawContent);
  const overrideTargets = extractOverrideTargets(rawContent);
  const hasTests = detectTests(rawContent);
  const dhCompatLevel = await readCompatLevel(projectDir, rawContent);

  return {
    buildSystem,
    dhCompatLevel,
    dhAddons,
    overrideTargets,
    hasTests,
    rawContent,
  };
}

function detectBuildSystem(content: string): BuildSystem {
  if (/include\s+.*cdbs/.test(content)) {
    return "cdbs";
  }

  if (!/dh\s/.test(content) && /\$\(MAKE\)|make\s/.test(content)) {
    return "raw-make";
  }

  // Check for --buildsystem= flag
  const bsMatch = content.match(/--buildsystem[=\s]+(\S+)/);
  if (bsMatch) {
    const bs = bsMatch[1];
    if (bs === "cmake") return "dh-cmake";
    if (bs === "meson") return "dh-meson";
    if (bs.startsWith("python") || bs === "pybuild") return "dh-python";
    if (bs === "golang") return "dh-golang";
    if (bs === "autoconf" || bs === "autoreconf") return "dh-autotools";
    if (bs === "makefile") return "dh-makefile";
  }

  // Check --with addons for build system hints
  const withAddons = extractDhAddons(content);
  if (withAddons.includes("python3") || withAddons.includes("python2")) return "dh-python";
  if (withAddons.includes("golang")) return "dh-golang";

  if (/dh\s/.test(content)) {
    return "dh-default";
  }

  return "unknown";
}

function extractDhAddons(content: string): string[] {
  const addons = new Set<string>();
  const withMatches = content.matchAll(/--with[=\s]+([^\s\\]+)/g);
  for (const match of withMatches) {
    for (const addon of match[1].split(",")) {
      const trimmed = addon.trim();
      if (trimmed) addons.add(trimmed);
    }
  }
  return Array.from(addons);
}

function extractOverrideTargets(content: string): string[] {
  const targets: string[] = [];
  const matches = content.matchAll(/^(override_dh_\w+)\s*:/gm);
  for (const match of matches) {
    targets.push(match[1]);
  }
  return targets;
}

function detectTests(content: string): boolean {
  if (/override_dh_auto_test/.test(content)) return true;
  if (/DEB_BUILD_OPTIONS.*nocheck/.test(content)) return true;
  if (/dh_auto_test/.test(content)) return true;
  return false;
}

async function readCompatLevel(
  projectDir: string,
  rulesContent: string
): Promise<number | undefined> {
  // Check DH_COMPAT in rules
  const envMatch = rulesContent.match(/DH_COMPAT\s*[:=]\s*(\d+)/);
  if (envMatch) return parseInt(envMatch[1], 10);

  // Check debian/compat file
  try {
    const compat = await readFile(join(projectDir, "debian", "compat"), "utf-8");
    const level = parseInt(compat.trim(), 10);
    if (!isNaN(level)) return level;
  } catch {
    // no compat file
  }

  return undefined;
}

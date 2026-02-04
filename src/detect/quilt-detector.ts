import { readFile } from "fs/promises";
import { join } from "path";

export interface QuiltProfile {
  sourceFormat: string;
  isQuilt: boolean;
  patchCount: number;
  patchNames: string[];
}

export async function detectQuiltFormat(
  projectDir: string
): Promise<QuiltProfile> {
  const profile: QuiltProfile = {
    sourceFormat: "unknown",
    isQuilt: false,
    patchCount: 0,
    patchNames: [],
  };

  // Read debian/source/format
  try {
    const format = await readFile(
      join(projectDir, "debian", "source", "format"),
      "utf-8"
    );
    profile.sourceFormat = format.trim();
    profile.isQuilt = profile.sourceFormat === "3.0 (quilt)";
  } catch {
    // no source/format file — likely native or old format
  }

  // Read debian/patches/series for patch count
  try {
    const series = await readFile(
      join(projectDir, "debian", "patches", "series"),
      "utf-8"
    );
    const patches = series
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    profile.patchCount = patches.length;
    profile.patchNames = patches;
  } catch {
    // no patches
  }

  return profile;
}

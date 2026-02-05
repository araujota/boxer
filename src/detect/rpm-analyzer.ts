import { readFile, readdir } from "fs/promises";
import { join, basename } from "path";
import { BoxerError } from "../utils/errors.js";
import type {
  RpmMetadata,
  RpmChangelogEntry,
  ServiceInfo,
} from "../sync/types.js";

/**
 * Search for spec files in common locations:
 * - Root directory
 * - SPECS/
 * - rpm/
 * - .rpm/
 */
export async function findSpecFile(projectDir: string): Promise<string | undefined> {
  const searchDirs = [
    projectDir,
    join(projectDir, "SPECS"),
    join(projectDir, "rpm"),
    join(projectDir, ".rpm"),
  ];

  for (const dir of searchDirs) {
    try {
      const entries = await readdir(dir);
      const specFile = entries.find((e) => e.endsWith(".spec"));
      if (specFile) {
        return join(dir, specFile);
      }
    } catch {
      // Directory doesn't exist, continue searching
    }
  }

  return undefined;
}

/**
 * Parse the %changelog section of a spec file
 */
export function parseRpmChangelog(content: string): RpmChangelogEntry[] {
  const entries: RpmChangelogEntry[] = [];

  // Find %changelog section
  const changelogMatch = content.match(/%changelog\s*\n([\s\S]*?)(?=%\w+\s*\n|$)/i);
  if (!changelogMatch) {
    return entries;
  }

  const changelogContent = changelogMatch[1];
  const lines = changelogContent.split("\n");

  // Changelog entry header format: * Wed Jan 01 2025 Author Name <email> - 1.0.0-1
  const headerRegex = /^\*\s+(\w{3}\s+\w{3}\s+\d{1,2}\s+\d{4})\s+(.+?)\s*(?:-\s*)?(\S+)?$/;

  let current: Partial<RpmChangelogEntry> | null = null;
  const currentChanges: string[] = [];

  for (const line of lines) {
    const headerMatch = line.match(headerRegex);
    if (headerMatch) {
      // Save previous entry
      if (current?.date) {
        current.changes = [...currentChanges];
        entries.push(current as RpmChangelogEntry);
        currentChanges.length = 0;
      }
      current = {
        date: headerMatch[1],
        author: headerMatch[2].trim(),
        version: headerMatch[3] || "",
        changes: [],
      };
      continue;
    }

    // Change lines start with -
    if (current && /^\s*-\s/.test(line)) {
      currentChanges.push(line.trim().replace(/^-\s+/, ""));
    } else if (current && /^\s+\S/.test(line) && currentChanges.length > 0) {
      // Continuation of previous change
      currentChanges[currentChanges.length - 1] += " " + line.trim();
    }
  }

  // Save last entry
  if (current?.date) {
    current.changes = [...currentChanges];
    entries.push(current as RpmChangelogEntry);
  }

  return entries;
}

/**
 * Parse a spec file and extract metadata
 */
export function parseSpecFile(content: string): RpmMetadata {
  const result: RpmMetadata = {
    packageName: "",
    version: "",
    release: "1",
    summary: "",
    license: "",
    buildRequires: [],
    requires: [],
    provides: [],
    architecture: "x86_64",
    specFile: "",
  };

  // Simple tag extraction
  const getTag = (tag: string): string => {
    const regex = new RegExp(`^${tag}:\\s*(.+)$`, "im");
    const match = content.match(regex);
    return match?.[1]?.trim() ?? "";
  };

  // Multi-value tag extraction (like BuildRequires)
  const getMultiTag = (tag: string): string[] => {
    const values: string[] = [];
    const regex = new RegExp(`^${tag}:\\s*(.+)$`, "gim");
    let match;
    while ((match = regex.exec(content)) !== null) {
      // Split on commas and handle each value
      const parts = match[1].split(",").map((p) => p.trim());
      for (const part of parts) {
        // Remove version constraints like >= 1.0
        const name = part.replace(/\s*[<>=!]+\s*\S+$/, "").trim();
        if (name && !name.startsWith("%{")) {
          values.push(name);
        }
      }
    }
    return values;
  };

  result.packageName = getTag("Name");
  result.version = getTag("Version");
  result.release = getTag("Release") || "1";
  result.summary = getTag("Summary");
  result.license = getTag("License");
  result.architecture = getTag("BuildArch") || getTag("ExclusiveArch") || "x86_64";

  // Handle epoch
  const epochStr = getTag("Epoch");
  if (epochStr) {
    const epoch = parseInt(epochStr, 10);
    if (!isNaN(epoch)) {
      result.epoch = epoch;
    }
  }

  // Extract dependencies
  result.buildRequires = getMultiTag("BuildRequires");
  result.requires = getMultiTag("Requires");
  result.provides = getMultiTag("Provides");

  // Parse changelog
  result.changelog = parseRpmChangelog(content);

  return result;
}

/**
 * Parse a systemd service file content
 */
function parseServiceFileContent(content: string): Partial<ServiceInfo> {
  const info: Partial<ServiceInfo> = {};

  const getField = (section: string, key: string): string | undefined => {
    const regex = new RegExp(`\\[${section}\\][\\s\\S]*?^${key}=(.+)$`, "m");
    const match = content.match(regex);
    return match?.[1]?.trim();
  };

  const getFieldAll = (section: string, key: string): string[] => {
    const results: string[] = [];
    const sectionRegex = new RegExp(`\\[${section}\\]([\\s\\S]*?)(?=\\[|$)`);
    const sectionMatch = content.match(sectionRegex);
    if (sectionMatch) {
      const fieldRegex = new RegExp(`^${key}=(.+)$`, "gm");
      let m;
      while ((m = fieldRegex.exec(sectionMatch[1])) !== null) {
        results.push(m[1].trim());
      }
    }
    return results;
  };

  info.execStart = getField("Service", "ExecStart");
  info.type = getField("Service", "Type");
  info.user = getField("Service", "User");
  info.restart = getField("Service", "Restart");

  const after = getField("Unit", "After");
  if (after) info.after = after.split(/\s+/);

  const requires = getField("Unit", "Requires");
  if (requires) info.requires = requires.split(/\s+/);

  const wantedBy = getFieldAll("Install", "WantedBy");
  if (wantedBy.length > 0) info.wantedBy = wantedBy;

  return info;
}

/**
 * Find systemd service files in the project
 */
async function findRpmServiceFiles(projectDir: string): Promise<ServiceInfo[]> {
  const services: ServiceInfo[] = [];
  const searchDirs = [
    projectDir,
    join(projectDir, "SOURCES"),
    join(projectDir, "systemd"),
    join(projectDir, "etc", "systemd", "system"),
    join(projectDir, "usr", "lib", "systemd", "system"),
  ];

  for (const dir of searchDirs) {
    try {
      const entries = await readdir(dir);
      for (const entry of entries) {
        if (entry.endsWith(".service")) {
          const serviceName = basename(entry, ".service");
          const filePath = join(dir, entry);

          let serviceExtra: Partial<ServiceInfo> = {};
          try {
            const content = await readFile(filePath, "utf-8");
            serviceExtra = parseServiceFileContent(content);
          } catch {
            // can't read service file content
          }

          services.push({
            unitName: entry,
            serviceName,
            filePath,
            ...serviceExtra,
          });
        }
      }
    } catch {
      // Directory doesn't exist, skip
    }
  }

  return services;
}

/**
 * Detect if an RPM project has a %check section (tests)
 */
function detectRpmTests(specContent: string): boolean {
  // Look for %check section with content
  const checkMatch = specContent.match(/%check\s*\n([\s\S]*?)(?=%\w+|$)/i);
  if (checkMatch) {
    const checkContent = checkMatch[1].trim();
    // Filter out comments and empty lines
    const hasCommands = checkContent.split("\n").some(
      (line) => line.trim() && !line.trim().startsWith("#")
    );
    return hasCommands;
  }
  return false;
}

/**
 * Analyze an RPM project directory
 */
export async function analyzeRpmProject(
  projectDir: string
): Promise<{ rpm: RpmMetadata; services: ServiceInfo[] }> {
  const specFile = await findSpecFile(projectDir);

  if (!specFile) {
    throw new BoxerError(
      `No .spec file found in ${projectDir}`,
      "NOT_RPM_PROJECT"
    );
  }

  let specContent: string;
  try {
    specContent = await readFile(specFile, "utf-8");
  } catch (error) {
    throw new BoxerError(
      `Failed to read spec file: ${specFile}`,
      "SPEC_READ_FAILED",
      error instanceof Error ? error.message : String(error)
    );
  }

  const rpm = parseSpecFile(specContent);
  rpm.specFile = specFile;

  const services = await findRpmServiceFiles(projectDir);

  return { rpm, services };
}

/**
 * Detect if an RPM project has tests based on spec file content
 */
export function detectRpmTestsFromMetadata(rpm: RpmMetadata, specContent?: string): boolean {
  if (specContent) {
    return detectRpmTests(specContent);
  }
  // If we don't have spec content, we can't determine test status
  return false;
}

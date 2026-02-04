import { readFile, readdir, stat } from "fs/promises";
import { join, basename } from "path";
import { BoxerError } from "../utils/errors.js";
import type {
  DebianMetadata,
  ServiceInfo,
  ChangelogEntry,
  DependencySpec,
  MaintainerScript,
} from "../sync/types.js";

export function parseDependencyList(raw: string): string[] {
  const seen = new Set<string>();
  const parts = raw.split(",");
  for (const part of parts) {
    // Take only the first alternative (before |)
    const primary = part.split("|")[0].trim();
    if (!primary) continue;
    // Strip version constraints like (>= 1.0)
    const name = primary.replace(/\s*\([^)]*\)\s*/g, "").trim();
    if (!name) continue;
    // Filter out dpkg substitution variables
    if (name.startsWith("${") && name.endsWith("}")) continue;
    seen.add(name);
  }
  return Array.from(seen);
}

export function parseDependencyListFull(raw: string): DependencySpec[] {
  const result: DependencySpec[] = [];
  const parts = raw.split(",");
  for (const part of parts) {
    const alternatives = part.split("|").map((a) => a.trim()).filter(Boolean);
    if (alternatives.length === 0) continue;

    const primary = parseSingleDep(alternatives[0]);
    if (!primary) continue;
    // Filter out dpkg substitution variables
    if (primary.name.startsWith("${") && primary.name.endsWith("}")) continue;

    if (alternatives.length > 1) {
      primary.alternatives = alternatives
        .slice(1)
        .map(parseSingleDep)
        .filter((d): d is DependencySpec => d !== null);
    }

    result.push(primary);
  }
  return result;
}

function parseSingleDep(raw: string): DependencySpec | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const match = trimmed.match(/^(\S+)(?:\s*\(\s*([<>=!]+)\s*(\S+)\s*\))?/);
  if (!match) return null;

  const spec: DependencySpec = { name: match[1] };
  if (match[2]) spec.constraint = match[2];
  if (match[3]) spec.version = match[3];
  return spec;
}

export function parseDebianChangelog(content: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];

  // Changelog entries start with: package (version) distribution; urgency=value
  const entryRegex =
    /^(\S+)\s+\(([^)]+)\)\s+([^;]+);\s+urgency=(\S+)/;
  const dateRegex = /^\s+--\s+(.+?)\s{2,}(.+)$/;

  const lines = content.split("\n");
  let current: Partial<ChangelogEntry> | null = null;
  const currentChanges: string[] = [];

  for (const line of lines) {
    const headerMatch = line.match(entryRegex);
    if (headerMatch) {
      // Save previous entry
      if (current?.packageName) {
        current.changes = [...currentChanges];
        entries.push(current as ChangelogEntry);
        currentChanges.length = 0;
      }
      current = {
        packageName: headerMatch[1],
        version: headerMatch[2],
        distribution: headerMatch[3].trim(),
        urgency: headerMatch[4],
        changes: [],
        maintainer: "",
        date: "",
      };
      continue;
    }

    const dateMatch = line.match(dateRegex);
    if (dateMatch && current) {
      current.maintainer = dateMatch[1].trim();
      current.date = dateMatch[2].trim();
      continue;
    }

    // Change lines start with *
    if (current && /^\s+\*\s/.test(line)) {
      currentChanges.push(line.trim().replace(/^\*\s+/, ""));
    } else if (current && /^\s+\S/.test(line) && currentChanges.length > 0) {
      // Continuation of previous change
      currentChanges[currentChanges.length - 1] += " " + line.trim();
    }
  }

  // Save last entry
  if (current?.packageName) {
    current.changes = [...currentChanges];
    entries.push(current as ChangelogEntry);
  }

  return entries;
}

export function parseDebianControl(controlContent: string): DebianMetadata {
  // Split into stanzas on blank lines
  const stanzas = controlContent.split(/\n\n+/).filter((s) => s.trim());

  const result: DebianMetadata = {
    packageName: "",
    binaryPackages: [],
    buildDepends: [],
    depends: [],
    architecture: "any",
    buildDependsFull: [],
    dependsFull: [],
    maintainerScripts: [],
  };

  for (const stanza of stanzas) {
    const fields = parseStanzaFields(stanza);

    if (fields["Source"]) {
      result.packageName = fields["Source"];
      if (fields["Build-Depends"]) {
        result.buildDepends = parseDependencyList(fields["Build-Depends"]);
        result.buildDependsFull = parseDependencyListFull(fields["Build-Depends"]);
      }
    }

    if (fields["Package"]) {
      result.binaryPackages.push(fields["Package"]);
      if (fields["Architecture"]) {
        result.architecture = fields["Architecture"];
      }
      if (fields["Depends"]) {
        const deps = parseDependencyList(fields["Depends"]);
        for (const dep of deps) {
          if (!result.depends.includes(dep)) {
            result.depends.push(dep);
          }
        }
        const depsFull = parseDependencyListFull(fields["Depends"]);
        for (const dep of depsFull) {
          if (!result.dependsFull.some((d) => d.name === dep.name)) {
            result.dependsFull.push(dep);
          }
        }
      }
    }
  }

  return result;
}

function parseStanzaFields(stanza: string): Record<string, string> {
  const fields: Record<string, string> = {};
  let currentKey = "";
  let currentValue = "";

  for (const line of stanza.split("\n")) {
    if (line.match(/^\s/) && currentKey) {
      // Continuation line
      currentValue += " " + line.trim();
    } else {
      // Save previous field
      if (currentKey) {
        fields[currentKey] = currentValue;
      }
      const match = line.match(/^([A-Za-z-]+)\s*:\s*(.*)/);
      if (match) {
        currentKey = match[1];
        currentValue = match[2].trim();
      } else {
        currentKey = "";
        currentValue = "";
      }
    }
  }
  // Save last field
  if (currentKey) {
    fields[currentKey] = currentValue;
  }

  return fields;
}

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

export async function findServiceFiles(projectDir: string): Promise<ServiceInfo[]> {
  const services: ServiceInfo[] = [];
  const searchDirs = [
    join(projectDir, "debian"),
    join(projectDir, "lib", "systemd", "system"),
    join(projectDir, "etc", "systemd", "system"),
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

const MAINTAINER_SCRIPT_TYPES = ["preinst", "postinst", "prerm", "postrm"] as const;

export async function findMaintainerScripts(
  projectDir: string
): Promise<MaintainerScript[]> {
  const scripts: MaintainerScript[] = [];
  const debianDir = join(projectDir, "debian");

  for (const scriptType of MAINTAINER_SCRIPT_TYPES) {
    const filePath = join(debianDir, scriptType);
    try {
      const fileStat = await stat(filePath);
      if (fileStat.isFile()) {
        const content = await readFile(filePath, "utf-8");
        scripts.push({
          type: scriptType,
          filePath,
          hasContent: content.trim().length > 0,
        });
      }
    } catch {
      // script doesn't exist
    }
  }

  return scripts;
}

export async function analyzeDebianProject(
  projectDir: string
): Promise<{ debian: DebianMetadata; services: ServiceInfo[] }> {
  const controlPath = join(projectDir, "debian", "control");
  let controlContent: string;
  try {
    controlContent = await readFile(controlPath, "utf-8");
  } catch {
    throw new BoxerError(
      `No debian/control found in ${projectDir}`,
      "NOT_DEBIAN_PROJECT"
    );
  }

  const debian = parseDebianControl(controlContent);
  const services = await findServiceFiles(projectDir);
  const maintainerScripts = await findMaintainerScripts(projectDir);

  debian.maintainerScripts = maintainerScripts;

  // Parse changelog if available
  try {
    const changelogContent = await readFile(
      join(projectDir, "debian", "changelog"),
      "utf-8"
    );
    debian.changelog = parseDebianChangelog(changelogContent);
    if (debian.changelog.length > 0) {
      debian.version = debian.changelog[0].version;
      debian.distribution = debian.changelog[0].distribution;
    }
  } catch {
    // no changelog
  }

  return { debian, services };
}

import { z } from "zod";
import { readFile, writeFile, unlink, readdir, mkdir } from "fs/promises";
import { join } from "path";
import { homedir } from "os";

// --- Types ---

export const packageSpecSchema = z.object({
  name: z.string().min(1),
  version: z.string().optional(),
});

export type PackageSpec = z.infer<typeof packageSpecSchema>;

const vmConfigSchema = z.object({
  name: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  distro: z.string(),
  version: z.string(),
  customImageUrl: z.string().optional(),
  cpus: z.number(),
  memory: z.string(),
  disk: z.string(),
  packages: z.array(packageSpecSchema),
  provisionScripts: z.array(z.string()).optional(),
});

export type VMConfig = z.infer<typeof vmConfigSchema>;

export type VMConfigUpdate = Partial<Omit<VMConfig, "name" | "createdAt" | "updatedAt">>;

// --- Persistence ---

function configDir(): string {
  return join(homedir(), ".boxer", "configs");
}

function configPath(name: string): string {
  return join(configDir(), `${name}.json`);
}

export async function saveConfig(config: VMConfig): Promise<void> {
  const dir = configDir();
  await mkdir(dir, { recursive: true });
  await writeFile(configPath(config.name), JSON.stringify(config, null, 2), "utf-8");
}

export async function loadConfig(name: string): Promise<VMConfig | undefined> {
  try {
    const data = await readFile(configPath(name), "utf-8");
    return vmConfigSchema.parse(JSON.parse(data));
  } catch {
    return undefined;
  }
}

export async function deleteConfig(name: string): Promise<void> {
  try {
    await unlink(configPath(name));
  } catch {
    // ignore if not found
  }
}

export async function listConfigs(): Promise<string[]> {
  try {
    const files = await readdir(configDir());
    return files
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""));
  } catch {
    return [];
  }
}

// --- Diff engine ---

export interface ConfigChange {
  field: string;
  from: unknown;
  to: unknown;
  type: "hot" | "cold";
}

export interface PackageChange {
  action: "install" | "upgrade" | "remove";
  name: string;
  fromVersion?: string;
  toVersion?: string;
}

export interface ConfigDiff {
  changes: ConfigChange[];
  packageChanges: PackageChange[];
  hasHotChanges: boolean;
  hasColdChanges: boolean;
}

const COLD_FIELDS: (keyof VMConfigUpdate)[] = [
  "distro",
  "version",
  "customImageUrl",
  "cpus",
  "memory",
  "disk",
  "provisionScripts",
];

export function diffConfig(current: VMConfig, update: VMConfigUpdate): ConfigDiff {
  const changes: ConfigChange[] = [];
  const packageChanges: PackageChange[] = [];

  for (const field of COLD_FIELDS) {
    if (update[field] === undefined) continue;
    const cur = JSON.stringify(current[field]);
    const upd = JSON.stringify(update[field]);
    if (cur !== upd) {
      changes.push({ field, from: current[field], to: update[field], type: "cold" });
    }
  }

  if (update.packages !== undefined) {
    const currentMap = new Map(current.packages.map((p) => [p.name, p.version]));
    const updateMap = new Map(update.packages.map((p) => [p.name, p.version]));

    for (const [name, ver] of updateMap) {
      const curVer = currentMap.get(name);
      if (curVer === undefined) {
        packageChanges.push({ action: "install", name, toVersion: ver });
      } else if (curVer !== ver) {
        packageChanges.push({ action: "upgrade", name, fromVersion: curVer, toVersion: ver });
      }
    }
    for (const [name, ver] of currentMap) {
      if (!updateMap.has(name)) {
        packageChanges.push({ action: "remove", name, fromVersion: ver });
      }
    }

    if (packageChanges.length > 0) {
      changes.push({
        field: "packages",
        from: current.packages,
        to: update.packages,
        type: "hot",
      });
    }
  }

  return {
    changes,
    packageChanges,
    hasHotChanges: packageChanges.length > 0,
    hasColdChanges: changes.some((c) => c.type === "cold"),
  };
}

// --- Merge ---

export function mergeConfig(current: VMConfig, update: VMConfigUpdate): VMConfig {
  return {
    ...current,
    ...update,
    name: current.name,
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString(),
  };
}

// --- Helper ---

export function formatPkgSpec(name: string, version?: string): string {
  return version ? `${name}=${version}` : name;
}

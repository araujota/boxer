/**
 * Project-level configuration for Boxer.
 * Loads .boxer.json or .boxer.yaml from project root.
 */

import { readFile } from "fs/promises";
import { join } from "path";
import { parse as parseYaml } from "yaml";

export interface BoxerWatchConfig {
  /** Debounce delay in milliseconds (default: 1000) */
  debounceMs?: number;
  /** Build timeout in milliseconds (default: 300000) */
  buildTimeoutMs?: number;
  /** Custom build command */
  buildCommand?: string;
  /** Patterns to ignore when watching */
  ignorePatterns?: string[];
}

export interface BoxerLintConfig {
  /** Lintian profile to use */
  profile?: string;
  /** Tags to suppress */
  suppressTags?: string[];
  /** Include pedantic tags */
  includePedantic?: boolean;
  /** Use cached results */
  useCache?: boolean;
}

export interface BoxerMatrixTarget {
  distro: string;
  version: string;
}

export interface BoxerMatrixConfig {
  /** Default test targets */
  targets?: BoxerMatrixTarget[];
  /** Setup command to run before tests */
  setupCommand?: string;
  /** Test timeout in milliseconds */
  timeout?: number;
  /** Clean up VMs after tests */
  cleanup?: boolean;
}

export interface BoxerVMConfig {
  /** Default number of CPUs */
  cpus?: number;
  /** Default memory allocation */
  memory?: string;
  /** Default disk size */
  disk?: string;
  /** Default packages to install */
  packages?: string[];
}

export interface BoxerProjectConfig {
  /** Default VM name to use */
  defaultVm?: string;
  /** Default distro for new VMs */
  defaultDistro?: string;
  /** Default version for new VMs */
  defaultVersion?: string;
  /** Watch/sync configuration */
  watch?: BoxerWatchConfig;
  /** Lintian configuration */
  lint?: BoxerLintConfig;
  /** Matrix testing configuration */
  matrix?: BoxerMatrixConfig;
  /** Default VM configuration */
  vm?: BoxerVMConfig;
  /** Environment variables to set during builds */
  env?: Record<string, string>;
}

const CONFIG_FILES = [".boxer.json", ".boxer.yaml", ".boxer.yml", "boxer.config.json"];

/**
 * Load project configuration from the project root.
 *
 * @param projectDir The project root directory
 * @returns The project configuration, or undefined if no config file found
 */
export async function loadProjectConfig(
  projectDir: string
): Promise<BoxerProjectConfig | undefined> {
  for (const configFile of CONFIG_FILES) {
    const configPath = join(projectDir, configFile);
    try {
      const content = await readFile(configPath, "utf-8");

      if (configFile.endsWith(".yaml") || configFile.endsWith(".yml")) {
        return parseYaml(content) as BoxerProjectConfig;
      } else {
        return JSON.parse(content) as BoxerProjectConfig;
      }
    } catch {
      // File doesn't exist or can't be parsed, try next
      continue;
    }
  }

  return undefined;
}

/**
 * Merge project config with tool-specific parameters.
 * Tool parameters take precedence over project config.
 */
export function mergeWithProjectConfig<T extends object>(
  projectConfig: BoxerProjectConfig | undefined,
  toolParams: T,
  configSection: keyof BoxerProjectConfig
): T {
  if (!projectConfig) return toolParams;

  const sectionConfig = projectConfig[configSection];
  if (!sectionConfig || typeof sectionConfig !== "object") return toolParams;

  // Tool params take precedence
  return { ...sectionConfig, ...toolParams } as T;
}

/**
 * Get a specific value from project config with a default fallback.
 */
export function getProjectConfigValue<T>(
  projectConfig: BoxerProjectConfig | undefined,
  path: string,
  defaultValue: T
): T {
  if (!projectConfig) return defaultValue;

  const parts = path.split(".");
  let value: unknown = projectConfig;

  for (const part of parts) {
    if (value === null || value === undefined || typeof value !== "object") {
      return defaultValue;
    }
    value = (value as Record<string, unknown>)[part];
  }

  return (value as T) ?? defaultValue;
}

/**
 * Build environment variables from project config.
 */
export function buildEnvFromConfig(
  projectConfig: BoxerProjectConfig | undefined
): Record<string, string> {
  const env: Record<string, string> = {};

  if (projectConfig?.env) {
    Object.assign(env, projectConfig.env);
  }

  return env;
}

// Cache for loaded configs to avoid repeated file reads
const configCache = new Map<string, { config: BoxerProjectConfig | undefined; loadedAt: number }>();
const CACHE_TTL_MS = 30_000; // 30 seconds

/**
 * Load project configuration with caching.
 */
export async function loadProjectConfigCached(
  projectDir: string
): Promise<BoxerProjectConfig | undefined> {
  const cached = configCache.get(projectDir);
  if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) {
    return cached.config;
  }

  const config = await loadProjectConfig(projectDir);
  configCache.set(projectDir, { config, loadedAt: Date.now() });

  return config;
}

/**
 * Clear the config cache for a specific project or all projects.
 */
export function clearConfigCache(projectDir?: string): void {
  if (projectDir) {
    configCache.delete(projectDir);
  } else {
    configCache.clear();
  }
}

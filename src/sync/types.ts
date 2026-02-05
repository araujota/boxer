import type { FSWatcher } from "chokidar";
import type { BuildDiagnosis } from "../detect/build-diagnosis.js";

// Package format discriminator
export type PackageFormat = "deb" | "rpm";

export interface ChangelogEntry {
  packageName: string;
  version: string;
  distribution: string;
  urgency: string;
  changes: string[];
  maintainer: string;
  date: string;
}

// RPM-specific types
export interface RpmChangelogEntry {
  date: string;        // "Wed Jan 01 2025"
  author: string;      // "Name <email>"
  version: string;     // "1.0.0-1"
  changes: string[];
}

export interface RpmMetadata {
  packageName: string;
  version: string;
  release: string;
  epoch?: number;
  summary: string;
  license: string;
  buildRequires: string[];
  requires: string[];
  provides: string[];
  architecture: string;
  specFile: string;
  changelog?: RpmChangelogEntry[];
}

export interface DependencySpec {
  name: string;
  constraint?: string;
  version?: string;
  alternatives?: DependencySpec[];
}

export interface MaintainerScript {
  type: "preinst" | "postinst" | "prerm" | "postrm";
  filePath: string;
  hasContent: boolean;
}

export interface DebianMetadata {
  packageName: string;
  binaryPackages: string[];
  buildDepends: string[];
  depends: string[];
  architecture: string;
  changelog?: ChangelogEntry[];
  version?: string;
  distribution?: string;
  buildDependsFull: DependencySpec[];
  dependsFull: DependencySpec[];
  maintainerScripts: MaintainerScript[];
}

export interface ServiceInfo {
  unitName: string;
  serviceName: string;
  filePath: string;
  execStart?: string;
  type?: string;
  user?: string;
  restart?: string;
  after?: string[];
  requires?: string[];
  wantedBy?: string[];
}

// Base interface for all project profiles
export interface BaseProjectProfile {
  projectDir: string;
  services: ServiceInfo[];
  primaryService?: string;
  buildCommand: string;
  buildOutputPattern: string;
  detectedAt: Date;
  hasTests?: boolean;
}

// Debian-specific project profile
export interface DebianProjectProfile extends BaseProjectProfile {
  projectType: "debian";
  debian: DebianMetadata;
  changesFile?: string;
  buildSystem?: string;
  dhAddons?: string[];
  overrideTargets?: string[];
  gbpDetected?: boolean;
  sourceFormat?: string;
  isQuilt?: boolean;
  patchCount?: number;
}

// RPM-specific project profile
export interface RpmProjectProfile extends BaseProjectProfile {
  projectType: "rpm";
  rpm: RpmMetadata;
  mockProfile?: string;
}

// Discriminated union of all project profile types
export type ProjectProfile = DebianProjectProfile | RpmProjectProfile;

export enum SyncAction {
  Skip = "Skip",
  BuildInstall = "BuildInstall",
  BuildInstallRestart = "BuildInstallRestart",
  BuildInstallDaemonReload = "BuildInstallDaemonReload",
  BuildInstallFixDeps = "BuildInstallFixDeps",
}

export interface ClassifiedChange {
  filePath: string;
  action: SyncAction;
  reason: string;
}

export interface BatchClassification {
  changes: ClassifiedChange[];
  resolvedAction: SyncAction;
  skippedCount: number;
  actionableCount: number;
}

export interface SyncResult {
  success: boolean;
  action: SyncAction;
  buildDurationMs: number;
  installDurationMs: number;
  postActionDurationMs: number;
  totalDurationMs: number;
  debFile?: string;
  rpmFile?: string;
  srpmFile?: string;
  packageFile?: string;  // Unified: .deb or .rpm path
  buildOutput?: string;
  error?: string;
  triggeredBy: string[];
  changesFile?: string;
  diagnosis?: BuildDiagnosis;
}

export interface SmartWatcherOptions {
  vmName: string;
  projectDir: string;
  profile: ProjectProfile;
  debounceMs?: number;
  buildCommand?: string;
  buildTimeoutMs?: number;
  onSync?: (result: SyncResult) => void;
}

export interface SmartWatcher {
  watcher: FSWatcher;
  profile: ProjectProfile;
  stop(): Promise<void>;
  isRunning(): boolean;
  getLastResult(): SyncResult | undefined;
  getSyncCount(): number;
}

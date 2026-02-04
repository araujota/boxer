import type { FSWatcher } from "chokidar";
import type { BuildDiagnosis } from "../detect/build-diagnosis.js";

export interface ChangelogEntry {
  packageName: string;
  version: string;
  distribution: string;
  urgency: string;
  changes: string[];
  maintainer: string;
  date: string;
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

export interface ProjectProfile {
  projectType: "debian";
  projectDir: string;
  debian: DebianMetadata;
  services: ServiceInfo[];
  primaryService?: string;
  buildCommand: string;
  buildOutputPattern: string;
  detectedAt: Date;
  changesFile?: string;
  buildSystem?: string;
  dhAddons?: string[];
  overrideTargets?: string[];
  hasTests?: boolean;
  gbpDetected?: boolean;
  sourceFormat?: string;
  isQuilt?: boolean;
  patchCount?: number;
}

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

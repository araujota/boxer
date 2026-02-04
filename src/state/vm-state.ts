import type { FSWatcher } from "chokidar";
import type { LogStreamer } from "../logs/log-streamer.js";
import type { VMConfig } from "../config/vm-config.js";
import type { SmartWatcher, ProjectProfile } from "../sync/types.js";

export interface VMEntry {
  name: string;
  createdAt: Date;
  watcher?: FSWatcher;
  logStreamer?: LogStreamer;
  watchDir?: string;
  config?: VMConfig;
  smartWatcher?: SmartWatcher;
  projectProfile?: ProjectProfile;
}

const vms = new Map<string, VMEntry>();

export function getVM(name: string): VMEntry | undefined {
  return vms.get(name);
}

export function setVM(name: string, entry: VMEntry): void {
  vms.set(name, entry);
}

export function removeVM(name: string): boolean {
  return vms.delete(name);
}

export function getAllVMs(): VMEntry[] {
  return Array.from(vms.values());
}

export function hasVM(name: string): boolean {
  return vms.has(name);
}

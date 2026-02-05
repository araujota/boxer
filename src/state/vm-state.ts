import type { FSWatcher } from "chokidar";
import type { LogStreamer } from "../logs/log-streamer.js";
import type { VMConfig } from "../config/vm-config.js";
import type { SmartWatcher, ProjectProfile } from "../sync/types.js";
import { KeyedMutex, withKeyedMutex } from "../utils/mutex.js";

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
const vmMutex = new KeyedMutex();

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

/**
 * Execute a function while holding a lock for a specific VM.
 * Prevents concurrent modifications to the same VM state.
 *
 * @param name VM name to lock
 * @param fn Function to execute while holding the lock
 * @returns Result of the function
 */
export async function withVMLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  return withKeyedMutex(vmMutex, name, fn);
}

/**
 * Check if a VM is currently being modified.
 */
export function isVMLocked(name: string): boolean {
  return vmMutex.isLocked(name);
}

/**
 * Get all VMs that are currently locked.
 */
export function getLockedVMs(): string[] {
  return vmMutex.getLockedKeys();
}

/**
 * Clean up unused mutex resources.
 */
export function cleanupMutexes(): number {
  return vmMutex.cleanup();
}

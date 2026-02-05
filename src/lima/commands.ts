import { exec, type ExecResult } from "../utils/exec.js";
import { BoxerError } from "../utils/errors.js";
import { withRetry, RETRY_PRESETS, isRetryableError } from "../utils/retry.js";

export async function limaCreate(name: string, yamlPath: string): Promise<ExecResult> {
  const result = await exec("limactl", ["create", "--name", name, yamlPath], {
    timeout: 600_000,
  });
  if (result.exitCode !== 0) {
    throw new BoxerError(
      `Failed to create VM "${name}"`,
      "LIMA_CREATE_FAILED",
      result.stderr
    );
  }
  return result;
}

export async function limaStart(name: string): Promise<ExecResult> {
  return withRetry(
    async () => {
      const result = await exec("limactl", ["start", name], {
        timeout: 600_000,
      });
      if (result.exitCode !== 0) {
        const error = new BoxerError(
          `Failed to start VM "${name}"`,
          "LIMA_START_FAILED",
          result.stderr
        );
        // Check if this is a retryable error
        if (isRetryableError(error, RETRY_PRESETS.lima.retryableErrors)) {
          throw error;
        }
        // Non-retryable errors should be thrown without retry
        throw error;
      }
      return result;
    },
    RETRY_PRESETS.lima
  );
}

export async function limaStop(name: string): Promise<ExecResult> {
  const result = await exec("limactl", ["stop", name], {
    timeout: 120_000,
  });
  if (result.exitCode !== 0) {
    throw new BoxerError(
      `Failed to stop VM "${name}"`,
      "LIMA_STOP_FAILED",
      result.stderr
    );
  }
  return result;
}

export async function limaDelete(name: string, force?: boolean): Promise<ExecResult> {
  const args = ["delete", name];
  if (force) args.push("--force");
  const result = await exec("limactl", args, {
    timeout: 120_000,
  });
  if (result.exitCode !== 0) {
    throw new BoxerError(
      `Failed to delete VM "${name}"`,
      "LIMA_DELETE_FAILED",
      result.stderr
    );
  }
  return result;
}

export interface LimaInstance {
  name: string;
  status: string;
  arch: string;
  cpus: number;
  memory: number;
  disk: number;
  dir: string;
}

export async function limaList(name?: string): Promise<LimaInstance[]> {
  const args = ["list", "--json"];
  if (name) args.push(name);
  const result = await exec("limactl", args);
  if (result.exitCode !== 0) {
    throw new BoxerError(
      "Failed to list VMs",
      "LIMA_LIST_FAILED",
      result.stderr
    );
  }
  if (!result.stdout.trim()) return [];
  // limactl outputs one JSON object per line
  return result.stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as LimaInstance);
}

export async function limaShell(
  name: string,
  command: string,
  timeout?: number
): Promise<ExecResult> {
  return withRetry(
    async () => {
      const result = await exec("limactl", ["shell", name, "--", "sh", "-c", command], {
        timeout: timeout ?? 120_000,
      });
      // Only retry on connection-related failures, not command failures
      if (result.exitCode !== 0) {
        const errorText = result.stderr.toLowerCase();
        const isConnectionError = RETRY_PRESETS.network.retryableErrors.some(
          (pattern) => errorText.includes(pattern.toLowerCase())
        );
        if (isConnectionError) {
          throw new Error(result.stderr);
        }
      }
      return result;
    },
    RETRY_PRESETS.network
  );
}

export async function limaCopy(
  name: string,
  hostPath: string,
  guestPath: string
): Promise<ExecResult> {
  return withRetry(
    async () => {
      const result = await exec("limactl", [
        "copy",
        hostPath,
        `${name}:${guestPath}`,
      ]);
      if (result.exitCode !== 0) {
        const error = new BoxerError(
          `Failed to copy file to VM "${name}"`,
          "LIMA_COPY_FAILED",
          result.stderr
        );
        // Check if this is a retryable network error
        if (isRetryableError(error, RETRY_PRESETS.network.retryableErrors)) {
          throw error;
        }
        throw error;
      }
      return result;
    },
    RETRY_PRESETS.network
  );
}

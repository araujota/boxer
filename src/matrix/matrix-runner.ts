import { writeFile, mkdtemp } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { generateLimaYaml } from "../lima/config.js";
import { limaCreate, limaStart, limaShell, limaDelete, limaCopy } from "../lima/commands.js";
import { cleanupTempPath } from "../utils/cleanup.js";
import type { MatrixTarget, MatrixTestResult, MatrixResult } from "./types.js";

export interface MatrixRunOptions {
  debPath?: string;
  rpmPath?: string;
  setupCommand?: string;
  timeout?: number;
  cleanup?: boolean;
  /** Maximum number of VMs to create in parallel (default: unlimited) */
  parallelLimit?: number;
}

export async function runMatrix(
  targets: MatrixTarget[],
  testCommand: string,
  options?: MatrixRunOptions
): Promise<MatrixResult> {
  const cleanup = options?.cleanup ?? true;
  const timeout = options?.timeout ?? 600_000;
  const vmNames: string[] = [];
  const tempDirs: string[] = [];

  // Create and start VMs in parallel
  const createPromises = targets.map(async (target, i) => {
    const vmName = `boxer-matrix-${target.distro}-${target.version}-${i}`;
    vmNames.push(vmName);

    let tmpDir: string | undefined;
    try {
      const yaml = generateLimaYaml({
        name: vmName,
        distro: target.distro,
        version: target.version,
      });

      tmpDir = await mkdtemp(join(tmpdir(), "boxer-matrix-"));
      tempDirs.push(tmpDir);
      const yamlPath = join(tmpDir, `${vmName}.yaml`);
      await writeFile(yamlPath, yaml, "utf-8");

      await limaCreate(vmName, yamlPath);
      await limaStart(vmName);

      // Clean up temp file after VM is created
      await cleanupTempPath(tmpDir);

      return { vmName, target, error: undefined };
    } catch (error) {
      // Still try to clean up temp dir on error
      if (tmpDir) {
        await cleanupTempPath(tmpDir);
      }
      return {
        vmName,
        target,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  const created = await Promise.all(createPromises);

  // Run setup and tests on each VM
  const testPromises = created.map(async (vm): Promise<MatrixTestResult> => {
    if (vm.error) {
      return {
        target: vm.target,
        vmName: vm.vmName,
        success: false,
        exitCode: -1,
        stdout: "",
        stderr: vm.error,
        durationMs: 0,
        error: `VM creation failed: ${vm.error}`,
      };
    }

    try {
      // Copy .deb or .rpm if provided
      if (options?.debPath) {
        await limaCopy(vm.vmName, options.debPath, "/tmp/test.deb");
      }
      if (options?.rpmPath) {
        await limaCopy(vm.vmName, options.rpmPath, "/tmp/test.rpm");
      }

      // Run setup command
      if (options?.setupCommand) {
        await limaShell(vm.vmName, options.setupCommand, timeout);
      }

      // Run test command
      const start = Date.now();
      const result = await limaShell(vm.vmName, testCommand, timeout);
      const durationMs = Date.now() - start;

      return {
        target: vm.target,
        vmName: vm.vmName,
        success: result.exitCode === 0,
        exitCode: result.exitCode,
        stdout: result.stdout,
        stderr: result.stderr,
        durationMs,
      };
    } catch (error) {
      return {
        target: vm.target,
        vmName: vm.vmName,
        success: false,
        exitCode: -1,
        stdout: "",
        stderr: error instanceof Error ? error.message : String(error),
        durationMs: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  const results = await Promise.all(testPromises);

  // Cleanup VMs
  if (cleanup) {
    await Promise.all(
      vmNames.map(async (name) => {
        try {
          await limaDelete(name, true);
        } catch {
          // best-effort cleanup
        }
      })
    );
  }

  const allPassed = results.every((r) => r.success);
  const passCount = results.filter((r) => r.success).length;
  const summary = `${passCount}/${results.length} targets passed`;

  return {
    targets,
    results,
    allPassed,
    summary,
  };
}

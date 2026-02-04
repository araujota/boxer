import { limaShell } from "../lima/commands.js";

const MARKER_FILE = "/opt/boxer-venv/.boxer-installed-piuparts";

export interface PiupartsPhase {
  name: "install" | "upgrade" | "purge";
  passed: boolean;
  output: string;
}

export interface PiupartsResult {
  passed: boolean;
  phases: PiupartsPhase[];
  summary: string;
  rawOutput: string;
  warnings: string[];
  errors: string[];
}

export async function ensurePiupartsInstalled(
  vmName: string
): Promise<{ success: boolean; output: string }> {
  // Check marker
  const checkResult = await limaShell(
    vmName,
    `test -f '${MARKER_FILE}' && echo installed || echo missing`
  );
  if (checkResult.stdout.trim() === "installed") {
    return { success: true, output: "Already installed" };
  }

  const result = await limaShell(
    vmName,
    `sudo apt-get update -qq && sudo apt-get install -y -qq piuparts && sudo mkdir -p /opt/boxer-venv && sudo touch '${MARKER_FILE}'`,
    300_000
  );

  return {
    success: result.exitCode === 0,
    output: [result.stdout, result.stderr].filter(Boolean).join("\n"),
  };
}

export async function runPiuparts(
  vmName: string,
  debPath: string,
  options?: { existingChroot?: string; extraArgs?: string[]; timeout?: number }
): Promise<PiupartsResult> {
  const args = ["--no-network"];
  if (options?.existingChroot) {
    args.push(`--existing-chroot=${options.existingChroot}`);
  } else {
    args.push("--existing-chroot=/");
  }
  if (options?.extraArgs) {
    args.push(...options.extraArgs);
  }
  args.push(debPath);

  const result = await limaShell(
    vmName,
    `sudo piuparts ${args.join(" ")}`,
    options?.timeout ?? 600_000
  );

  return parsePiupartsOutput(
    [result.stdout, result.stderr].filter(Boolean).join("\n"),
    result.exitCode
  );
}

export function parsePiupartsOutput(raw: string, exitCode: number): PiupartsResult {
  const phases: PiupartsPhase[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];

  const lines = raw.split("\n");

  // Track phases
  let currentPhase: string | undefined;
  let currentOutput: string[] = [];

  for (const line of lines) {
    // Detect phase transitions
    if (/installing.*packages/i.test(line)) {
      if (currentPhase) {
        phases.push({
          name: currentPhase as PiupartsPhase["name"],
          passed: true,
          output: currentOutput.join("\n"),
        });
        currentOutput = [];
      }
      currentPhase = "install";
    } else if (/purging.*packages/i.test(line) || /removing.*packages/i.test(line)) {
      if (currentPhase) {
        phases.push({
          name: currentPhase as PiupartsPhase["name"],
          passed: true,
          output: currentOutput.join("\n"),
        });
        currentOutput = [];
      }
      currentPhase = "purge";
    } else if (/upgrading.*packages/i.test(line)) {
      if (currentPhase) {
        phases.push({
          name: currentPhase as PiupartsPhase["name"],
          passed: true,
          output: currentOutput.join("\n"),
        });
        currentOutput = [];
      }
      currentPhase = "upgrade";
    }

    currentOutput.push(line);

    if (/^WARN:/.test(line)) {
      warnings.push(line.replace(/^WARN:\s*/, ""));
    }
    if (/^ERROR:|FAIL/i.test(line)) {
      errors.push(line);
    }
  }

  // Push final phase
  if (currentPhase) {
    phases.push({
      name: currentPhase as PiupartsPhase["name"],
      passed: errors.length === 0,
      output: currentOutput.join("\n"),
    });
  }

  // If no phases detected, create a single install phase from full output
  if (phases.length === 0) {
    phases.push({
      name: "install",
      passed: exitCode === 0,
      output: raw,
    });
  }

  // Mark phases as failed if there are errors
  if (errors.length > 0 && phases.length > 0) {
    phases[phases.length - 1].passed = false;
  }

  const passed = exitCode === 0 && errors.length === 0;
  const summary = passed
    ? `piuparts passed (${phases.length} phases, ${warnings.length} warnings)`
    : `piuparts failed (${errors.length} errors, ${warnings.length} warnings)`;

  return {
    passed,
    phases,
    summary,
    rawOutput: raw,
    warnings,
    errors,
  };
}

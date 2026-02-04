import type { TestFramework, FrameworkInstallStatus } from "./types.js";
import { limaShell } from "../lima/commands.js";

const VENV_PATH = "/opt/boxer-venv";
const MARKER_PREFIX = `${VENV_PATH}/.boxer-installed-`;

export async function checkInstalled(
  vmName: string,
  framework: TestFramework
): Promise<FrameworkInstallStatus> {
  const markerFile = `${MARKER_PREFIX}${framework}`;
  const result = await limaShell(vmName, `test -f '${markerFile}' && echo installed || echo missing`);
  const installed = result.stdout.trim() === "installed";

  let version: string | undefined;
  if (installed) {
    if (framework === "testinfra") {
      const vResult = await limaShell(vmName, `${VENV_PATH}/bin/pip show pytest-testinfra 2>/dev/null | grep -i '^Version:' | awk '{print $2}'`);
      version = vResult.stdout.trim() || undefined;
    } else if (framework === "molecule") {
      const vResult = await limaShell(vmName, `${VENV_PATH}/bin/pip show molecule 2>/dev/null | grep -i '^Version:' | awk '{print $2}'`);
      version = vResult.stdout.trim() || undefined;
    } else if (framework === "beakerlib") {
      const vResult = await limaShell(vmName, `beakerlib-version 2>/dev/null || echo unknown`);
      version = vResult.stdout.trim() || "installed";
    }
  }

  return { framework, installed, version };
}

export async function installFramework(
  vmName: string,
  framework: TestFramework
): Promise<{ success: boolean; output: string }> {
  switch (framework) {
    case "testinfra":
      return installTestinfra(vmName);
    case "beakerlib":
      return installBeakerlib(vmName);
    case "molecule":
      return installMolecule(vmName);
  }
}

async function ensureVenv(vmName: string): Promise<{ success: boolean; output: string }> {
  const result = await limaShell(
    vmName,
    `sudo apt-get update -qq && sudo apt-get install -y -qq python3 python3-venv python3-pip && sudo python3 -m venv '${VENV_PATH}' && sudo '${VENV_PATH}/bin/pip' install --upgrade pip`,
    300_000
  );
  return {
    success: result.exitCode === 0,
    output: [result.stdout, result.stderr].filter(Boolean).join("\n"),
  };
}

async function writeMarker(vmName: string, framework: TestFramework): Promise<void> {
  await limaShell(vmName, `sudo mkdir -p '${VENV_PATH}' && sudo touch '${MARKER_PREFIX}${framework}'`);
}

async function installTestinfra(vmName: string): Promise<{ success: boolean; output: string }> {
  const venvResult = await ensureVenv(vmName);
  if (!venvResult.success) {
    return { success: false, output: `Failed to set up Python venv:\n${venvResult.output}` };
  }

  const result = await limaShell(
    vmName,
    `sudo '${VENV_PATH}/bin/pip' install pytest-testinfra`,
    300_000
  );

  if (result.exitCode !== 0) {
    return {
      success: false,
      output: `Failed to install pytest-testinfra:\n${[result.stdout, result.stderr].filter(Boolean).join("\n")}`,
    };
  }

  await writeMarker(vmName, "testinfra");
  return {
    success: true,
    output: [venvResult.output, result.stdout, result.stderr].filter(Boolean).join("\n"),
  };
}

async function installBeakerlib(vmName: string): Promise<{ success: boolean; output: string }> {
  const prereqResult = await limaShell(
    vmName,
    `sudo apt-get update -qq && sudo apt-get install -y -qq git make`,
    300_000
  );

  if (prereqResult.exitCode !== 0) {
    return {
      success: false,
      output: `Failed to install beakerlib prerequisites:\n${[prereqResult.stdout, prereqResult.stderr].filter(Boolean).join("\n")}`,
    };
  }

  const result = await limaShell(
    vmName,
    `rm -rf /tmp/beakerlib && git clone https://github.com/beakerlib/beakerlib.git /tmp/beakerlib && cd /tmp/beakerlib && sudo make install`,
    300_000
  );

  if (result.exitCode !== 0) {
    return {
      success: false,
      output: `Failed to install beakerlib from source:\n${[result.stdout, result.stderr].filter(Boolean).join("\n")}`,
    };
  }

  await writeMarker(vmName, "beakerlib");
  return {
    success: true,
    output: [prereqResult.stdout, result.stdout].filter(Boolean).join("\n"),
  };
}

async function installMolecule(vmName: string): Promise<{ success: boolean; output: string }> {
  const venvResult = await ensureVenv(vmName);
  if (!venvResult.success) {
    return { success: false, output: `Failed to set up Python venv:\n${venvResult.output}` };
  }

  const result = await limaShell(
    vmName,
    `sudo '${VENV_PATH}/bin/pip' install molecule ansible-core pytest-testinfra`,
    600_000
  );

  if (result.exitCode !== 0) {
    return {
      success: false,
      output: `Failed to install molecule:\n${[result.stdout, result.stderr].filter(Boolean).join("\n")}`,
    };
  }

  await writeMarker(vmName, "molecule");
  await writeMarker(vmName, "testinfra");
  return {
    success: true,
    output: [venvResult.output, result.stdout, result.stderr].filter(Boolean).join("\n"),
  };
}

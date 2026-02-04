import { limaShell } from "../lima/commands.js";

const MARKER_FILE = "/opt/boxer-venv/.boxer-installed-autopkgtest";

export async function checkAutopkgtestInstalled(vmName: string): Promise<boolean> {
  const result = await limaShell(
    vmName,
    `test -f '${MARKER_FILE}' && echo installed || echo missing`
  );
  return result.stdout.trim() === "installed";
}

export async function installAutopkgtest(
  vmName: string
): Promise<{ success: boolean; output: string }> {
  const result = await limaShell(
    vmName,
    `sudo apt-get update -qq && sudo apt-get install -y -qq autopkgtest && sudo mkdir -p /opt/boxer-venv && sudo touch '${MARKER_FILE}'`,
    300_000
  );

  return {
    success: result.exitCode === 0,
    output: [result.stdout, result.stderr].filter(Boolean).join("\n"),
  };
}

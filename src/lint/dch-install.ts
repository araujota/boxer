import { limaShell } from "../lima/commands.js";

const MARKER_FILE = "/opt/boxer-venv/.boxer-installed-devscripts";

export async function checkDevscriptsInstalled(vmName: string): Promise<boolean> {
  const result = await limaShell(
    vmName,
    `test -f '${MARKER_FILE}' && echo installed || echo missing`
  );
  return result.stdout.trim() === "installed";
}

export async function installDevscripts(
  vmName: string
): Promise<{ success: boolean; output: string }> {
  const result = await limaShell(
    vmName,
    `sudo apt-get update -qq && sudo apt-get install -y -qq devscripts && sudo mkdir -p /opt/boxer-venv && sudo touch '${MARKER_FILE}'`,
    300_000
  );

  return {
    success: result.exitCode === 0,
    output: [result.stdout, result.stderr].filter(Boolean).join("\n"),
  };
}

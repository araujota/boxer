import { exec } from "./exec.js";
import { BoxerError } from "./errors.js";

export async function checkPrerequisites(): Promise<void> {
  const missing: string[] = [];

  const limaResult = await exec("which", ["limactl"]);
  if (limaResult.exitCode !== 0) {
    missing.push("limactl (install: brew install lima)");
  }

  const tmuxResult = await exec("which", ["tmux"]);
  if (tmuxResult.exitCode !== 0) {
    missing.push("tmux (install: brew install tmux)");
  }

  if (missing.length > 0) {
    throw new BoxerError(
      "Missing required dependencies",
      "MISSING_DEPS",
      `Install the following:\n${missing.map((m) => `  - ${m}`).join("\n")}`
    );
  }
}

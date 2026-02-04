import { exec } from "../utils/exec.js";

const SESSION_PREFIX = "boxer-";

function sessionName(vmName: string): string {
  return `${SESSION_PREFIX}${vmName}`;
}

export async function createTmuxSession(vmName: string): Promise<boolean> {
  const name = sessionName(vmName);
  const result = await exec("tmux", [
    "new-session",
    "-d",
    "-s",
    name,
    "-x",
    "200",
    "-y",
    "50",
    `limactl shell ${vmName}`,
  ]);
  return result.exitCode === 0;
}

export async function killTmuxSession(vmName: string): Promise<boolean> {
  const name = sessionName(vmName);
  const result = await exec("tmux", ["kill-session", "-t", name]);
  return result.exitCode === 0;
}

export async function hasTmuxSession(vmName: string): Promise<boolean> {
  const name = sessionName(vmName);
  const result = await exec("tmux", ["has-session", "-t", name]);
  return result.exitCode === 0;
}

export function getTmuxSessionName(vmName: string): string {
  return sessionName(vmName);
}

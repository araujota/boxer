import { z } from "zod";
import { limaStart } from "../lima/commands.js";
import { createTmuxSession, getTmuxSessionName } from "../tmux/session.js";
import { LogStreamer } from "../logs/log-streamer.js";
import { getVM, setVM } from "../state/vm-state.js";
import { formatToolError } from "../utils/errors.js";
import { saveSession } from "../state/session-persistence.js";

export const boxerStartSchema = z.object({
  name: z.string().min(1).describe("Name of the VM to start"),
});

type BoxerStartInput = z.infer<typeof boxerStartSchema>;

export async function boxerStart(input: BoxerStartInput) {
  try {
    await limaStart(input.name);

    await createTmuxSession(input.name);

    const logStreamer = new LogStreamer(input.name);
    logStreamer.start();

    const existing = getVM(input.name);
    setVM(input.name, {
      name: input.name,
      createdAt: existing?.createdAt ?? new Date(),
      logStreamer,
      watcher: existing?.watcher,
      watchDir: existing?.watchDir,
      smartWatcher: existing?.smartWatcher,
      projectProfile: existing?.projectProfile,
    });

    await saveSession({
      vmName: input.name,
      savedAt: new Date().toISOString(),
      logStreamerRunning: true,
      smartWatcherRunning: false,
    });

    const sessionName = getTmuxSessionName(input.name);

    return {
      content: [
        {
          type: "text" as const,
          text: `VM "${input.name}" started successfully.\n\nTmux session: ${sessionName}\nAttach with: tmux attach -t ${sessionName}\n\nLog streamer is running. Use boxer_logs to view output.`,
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

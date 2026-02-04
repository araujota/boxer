import { z } from "zod";
import { limaStop } from "../lima/commands.js";
import { killTmuxSession } from "../tmux/session.js";
import { getVM, setVM } from "../state/vm-state.js";
import { stopWatcher } from "../watcher/file-watcher.js";
import { formatToolError } from "../utils/errors.js";
import { deleteSession } from "../state/session-persistence.js";

export const boxerStopSchema = z.object({
  name: z.string().min(1).describe("Name of the VM to stop"),
});

type BoxerStopInput = z.infer<typeof boxerStopSchema>;

export async function boxerStop(input: BoxerStopInput) {
  try {
    const vm = getVM(input.name);
    const cleanupActions: string[] = [];

    if (vm?.watcher) {
      await stopWatcher(vm.watcher);
      cleanupActions.push("File watcher stopped");
    }

    if (vm?.smartWatcher) {
      await vm.smartWatcher.stop();
      cleanupActions.push("Smart watcher stopped");
    }

    if (vm?.logStreamer) {
      vm.logStreamer.stop();
      cleanupActions.push("Log streamer stopped");
    }

    await killTmuxSession(input.name);
    cleanupActions.push("Tmux session killed");

    await limaStop(input.name);
    cleanupActions.push("VM stopped");

    await deleteSession(input.name);

    if (vm) {
      setVM(input.name, {
        name: input.name,
        createdAt: vm.createdAt,
      });
    }

    return {
      content: [
        {
          type: "text" as const,
          text: `VM "${input.name}" stopped.\n\n${cleanupActions.map((a) => `- ${a}`).join("\n")}`,
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

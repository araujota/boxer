import { z } from "zod";
import { limaDelete } from "../lima/commands.js";
import { killTmuxSession } from "../tmux/session.js";
import { getVM, removeVM } from "../state/vm-state.js";
import { stopWatcher } from "../watcher/file-watcher.js";
import { formatToolError } from "../utils/errors.js";
import { deleteConfig } from "../config/vm-config.js";
import { deleteSession } from "../state/session-persistence.js";

export const boxerDestroySchema = z.object({
  name: z.string().min(1).describe("Name of the VM to destroy"),
  force: z.boolean().default(false).describe("Force deletion even if VM is running"),
});

type BoxerDestroyInput = z.infer<typeof boxerDestroySchema>;

export async function boxerDestroy(input: BoxerDestroyInput) {
  try {
    const vm = getVM(input.name);

    if (vm?.watcher) {
      await stopWatcher(vm.watcher);
    }

    if (vm?.smartWatcher) {
      await vm.smartWatcher.stop();
    }

    if (vm?.logStreamer) {
      vm.logStreamer.stop();
    }

    await killTmuxSession(input.name);
    await limaDelete(input.name, input.force);
    removeVM(input.name);
    await deleteConfig(input.name);
    await deleteSession(input.name);

    return {
      content: [
        {
          type: "text" as const,
          text: `VM "${input.name}" has been permanently deleted.`,
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

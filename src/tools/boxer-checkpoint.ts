import { z } from "zod";
import { formatToolError } from "../utils/errors.js";
import {
  createCheckpoint,
  restoreCheckpoint,
  listCheckpoints,
  deleteCheckpoint,
} from "../checkpoint/checkpoint-manager.js";

export const boxerCheckpointSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  action: z.enum(["create", "restore", "list", "delete"]).describe(
    "Checkpoint action: create, restore, list, or delete"
  ),
  checkpointId: z.string().optional().describe("Checkpoint ID (required for restore/delete)"),
  label: z.string().optional().describe("Label for the checkpoint (required for create)"),
  notes: z.string().optional().describe("Custom notes for the checkpoint"),
});

type BoxerCheckpointInput = z.infer<typeof boxerCheckpointSchema>;

export async function boxerCheckpoint(input: BoxerCheckpointInput) {
  try {
    switch (input.action) {
      case "create": {
        const label = input.label ?? `checkpoint-${Date.now()}`;
        const metadata = await createCheckpoint(input.name, label, input.notes);
        return {
          content: [
            {
              type: "text" as const,
              text: [
                `## Checkpoint Created`,
                `- ID: ${metadata.id}`,
                `- Label: ${metadata.label}`,
                `- Packages: ${metadata.installedPackageCount}`,
                `- Created: ${metadata.createdAt}`,
                metadata.customNotes ? `- Notes: ${metadata.customNotes}` : "",
              ]
                .filter(Boolean)
                .join("\n"),
            },
          ],
        };
      }

      case "restore": {
        if (!input.checkpointId) {
          return {
            content: [{ type: "text" as const, text: "checkpointId is required for restore" }],
            isError: true as const,
          };
        }
        const result = await restoreCheckpoint(input.name, input.checkpointId);
        return {
          content: [
            {
              type: "text" as const,
              text: [
                `## Checkpoint Restored`,
                `- Status: ${result.success ? "SUCCESS" : "FAILED"}`,
                `- Packages added: ${result.packagesAdded}`,
                `- Packages removed: ${result.packagesRemoved}`,
                ...(result.errors.length > 0
                  ? ["", "### Errors", ...result.errors.map((e) => `- ${e}`)]
                  : []),
              ].join("\n"),
            },
          ],
        };
      }

      case "list": {
        const checkpoints = await listCheckpoints(input.name);
        if (checkpoints.length === 0) {
          return {
            content: [
              {
                type: "text" as const,
                text: `No checkpoints found for VM "${input.name}".`,
              },
            ],
          };
        }
        const lines = [`## Checkpoints for "${input.name}"`, ""];
        for (const cp of checkpoints) {
          lines.push(
            `- **${cp.id}** — ${cp.label} (${cp.installedPackageCount} pkgs, ${cp.createdAt})`
          );
        }
        return {
          content: [{ type: "text" as const, text: lines.join("\n") }],
        };
      }

      case "delete": {
        if (!input.checkpointId) {
          return {
            content: [{ type: "text" as const, text: "checkpointId is required for delete" }],
            isError: true as const,
          };
        }
        await deleteCheckpoint(input.name, input.checkpointId);
        return {
          content: [
            {
              type: "text" as const,
              text: `Checkpoint "${input.checkpointId}" deleted.`,
            },
          ],
        };
      }
    }
  } catch (error) {
    return formatToolError(error);
  }
}

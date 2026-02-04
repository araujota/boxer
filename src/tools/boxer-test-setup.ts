import { z } from "zod";
import { formatToolError } from "../utils/errors.js";
import { checkInstalled, installFramework } from "../testing/install.js";
import type { TestFramework } from "../testing/types.js";

export const boxerTestSetupSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  frameworks: z
    .array(z.enum(["testinfra", "beakerlib", "molecule"]))
    .min(1)
    .describe("Test frameworks to install"),
  force: z
    .boolean()
    .default(false)
    .describe("Force reinstall even if already installed"),
});

type BoxerTestSetupInput = z.infer<typeof boxerTestSetupSchema>;

export async function boxerTestSetup(input: BoxerTestSetupInput) {
  try {
    const results: string[] = [];

    for (const framework of input.frameworks) {
      const status = await checkInstalled(input.name, framework as TestFramework);

      if (status.installed && !input.force) {
        results.push(`${framework}: already installed${status.version ? ` (${status.version})` : ""} — skipped`);
        continue;
      }

      const installResult = await installFramework(input.name, framework as TestFramework);

      if (installResult.success) {
        const newStatus = await checkInstalled(input.name, framework as TestFramework);
        results.push(`${framework}: installed${newStatus.version ? ` (${newStatus.version})` : ""}`);
      } else {
        results.push(`${framework}: FAILED\n${installResult.output}`);
      }
    }

    const anyFailed = results.some((r) => r.includes("FAILED"));

    return {
      content: [
        {
          type: "text" as const,
          text: `Test framework setup${anyFailed ? " (with errors)" : " complete"}:\n\n${results.join("\n")}`,
        },
      ],
      ...(anyFailed ? { isError: true as const } : {}),
    };
  } catch (error) {
    return formatToolError(error);
  }
}

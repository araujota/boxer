import { z } from "zod";
import { writeFile, mkdtemp } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { generateLimaYaml } from "../lima/config.js";
import { limaCreate } from "../lima/commands.js";
import { setVM } from "../state/vm-state.js";
import { formatToolError } from "../utils/errors.js";
import { packageSpecSchema, saveConfig, type VMConfig } from "../config/vm-config.js";
import { cleanupTempPath } from "../utils/cleanup.js";

export const boxerCreateSchema = z.object({
  name: z.string().min(1).describe("Name for the VM instance"),
  distro: z.string().default("debian").describe("Linux distribution (debian, ubuntu)"),
  version: z.string().default("12").describe("Distribution version (e.g. 12, 13, 22.04, 24.04)"),
  cpus: z.number().min(1).max(16).default(2).describe("Number of CPUs"),
  memory: z.string().default("2GiB").describe("Memory allocation (e.g. 2GiB, 4GiB)"),
  disk: z.string().default("10GiB").describe("Disk size (e.g. 10GiB, 20GiB)"),
  packages: z.array(packageSpecSchema).default([]).describe("Additional apt packages to install during provisioning"),
  customImageUrl: z.string().optional().describe("Custom cloud image URL (overrides distro/version)"),
  provisionScripts: z.array(z.string()).optional().describe("Additional provisioning scripts to run after base setup"),
  arch: z.enum(["x86_64", "aarch64"]).optional().describe("Target architecture (defaults to host arch)"),
});

type BoxerCreateInput = z.infer<typeof boxerCreateSchema>;

export async function boxerCreate(input: BoxerCreateInput) {
  let tmpDir: string | undefined;
  try {
    const yaml = generateLimaYaml({
      name: input.name,
      distro: input.distro,
      version: input.version,
      cpus: input.cpus,
      memory: input.memory,
      disk: input.disk,
      packages: input.packages,
      customImageUrl: input.customImageUrl,
      provisionScripts: input.provisionScripts,
      arch: input.arch,
    });

    tmpDir = await mkdtemp(join(tmpdir(), "boxer-"));
    const yamlPath = join(tmpDir, `${input.name}.yaml`);
    await writeFile(yamlPath, yaml, "utf-8");

    const result = await limaCreate(input.name, yamlPath);

    const now = new Date().toISOString();
    const config: VMConfig = {
      name: input.name,
      createdAt: now,
      updatedAt: now,
      distro: input.distro,
      version: input.version,
      customImageUrl: input.customImageUrl,
      cpus: input.cpus,
      memory: input.memory,
      disk: input.disk,
      packages: input.packages,
      provisionScripts: input.provisionScripts,
    };

    await saveConfig(config);

    setVM(input.name, {
      name: input.name,
      createdAt: new Date(),
      config,
    });

    const archInfo = input.arch ? `, ${input.arch}` : "";
    return {
      content: [
        {
          type: "text" as const,
          text: `VM "${input.name}" created successfully (${input.distro} ${input.version}, ${input.cpus} CPUs, ${input.memory} RAM, ${input.disk} disk${archInfo}).\n\nUse boxer_start to boot the VM.${result.stdout ? `\n\n${result.stdout}` : ""}`,
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  } finally {
    // Clean up temp directory
    if (tmpDir) {
      await cleanupTempPath(tmpDir);
    }
  }
}

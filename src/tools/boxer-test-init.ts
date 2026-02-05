import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError } from "../utils/errors.js";
import { BoxerError } from "../utils/errors.js";
import { detectProject } from "../detect/project-detector.js";
import {
  generateMoleculeYml,
  generateConvergeYml,
  generateDelegatedCreateYml,
  generateDelegatedDestroyYml,
  generateSampleTest,
} from "../testing/scaffold.js";

export const boxerTestInitSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  projectDir: z
    .string()
    .min(1)
    .describe("Project directory for molecule/ scaffold"),
  scenario: z
    .string()
    .default("default")
    .describe("Molecule scenario name"),
  packageName: z
    .string()
    .optional()
    .describe("Package name (auto-detected from debian/control if omitted)"),
  includeTestinfra: z
    .boolean()
    .default(true)
    .describe("Include sample testinfra test"),
});

type BoxerTestInitInput = z.infer<typeof boxerTestInitSchema>;

export async function boxerTestInit(input: BoxerTestInitInput) {
  try {
    // Auto-detect package name if not provided
    let packageName = input.packageName;
    if (!packageName) {
      try {
        const profile = await detectProject(input.projectDir);
        packageName = profile.projectType === "debian"
          ? profile.debian.packageName
          : profile.rpm.packageName;
      } catch {
        // Detection failed — proceed without package name
      }
    }

    const scenarioDir = `${input.projectDir}/molecule/${input.scenario}`;
    const createdFiles: string[] = [];

    // Create directory structure
    const mkdirResult = await limaShell(
      input.name,
      `mkdir -p '${scenarioDir}/tests'`
    );
    if (mkdirResult.exitCode !== 0) {
      throw new BoxerError(
        "Failed to create molecule directory structure",
        "SCAFFOLD_WRITE_FAILED",
        mkdirResult.stderr
      );
    }

    // Write each file via heredoc
    const files: Array<{ path: string; content: string }> = [
      {
        path: `${scenarioDir}/molecule.yml`,
        content: generateMoleculeYml(input.scenario),
      },
      {
        path: `${scenarioDir}/converge.yml`,
        content: generateConvergeYml(packageName),
      },
      {
        path: `${scenarioDir}/create.yml`,
        content: generateDelegatedCreateYml(),
      },
      {
        path: `${scenarioDir}/destroy.yml`,
        content: generateDelegatedDestroyYml(),
      },
    ];

    if (input.includeTestinfra) {
      files.push({
        path: `${scenarioDir}/tests/test_default.py`,
        content: generateSampleTest(packageName),
      });
    }

    for (const file of files) {
      const writeResult = await limaShell(
        input.name,
        `cat > '${file.path}' << 'BOXEREOF'\n${file.content}\nBOXEREOF`
      );
      if (writeResult.exitCode !== 0) {
        throw new BoxerError(
          `Failed to write ${file.path}`,
          "SCAFFOLD_WRITE_FAILED",
          writeResult.stderr
        );
      }
      createdFiles.push(file.path);
    }

    const nextSteps = [
      `1. Install frameworks: boxer_test_setup with frameworks: ["molecule"]`,
      `2. Edit tests in ${scenarioDir}/tests/test_default.py`,
      `3. Run tests: boxer_test with framework: "molecule" and testPath: "${input.projectDir}"`,
    ];

    return {
      content: [
        {
          type: "text" as const,
          text: [
            `Molecule scaffold created in ${scenarioDir}/`,
            "",
            "Created files:",
            ...createdFiles.map((f) => `  ${f}`),
            "",
            "Next steps:",
            ...nextSteps,
          ].join("\n"),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

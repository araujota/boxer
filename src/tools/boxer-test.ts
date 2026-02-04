import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { BoxerError, formatToolError } from "../utils/errors.js";
import { checkInstalled } from "../testing/install.js";
import { buildTestinfraCommand, buildBeakerlibCommand, buildMoleculeCommand } from "../testing/commands.js";
import { parseTestinfraOutput } from "../testing/parsers/testinfra-parser.js";
import { parseBeakerlibOutput } from "../testing/parsers/beakerlib-parser.js";
import { parseMoleculeOutput } from "../testing/parsers/molecule-parser.js";
import type { TestResult } from "../testing/types.js";

export const boxerTestSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  framework: z
    .enum(["testinfra", "beakerlib", "molecule"])
    .describe("Test framework to use"),
  testPath: z
    .string()
    .min(1)
    .describe("Path to test file or project directory (molecule)"),
  timeout: z
    .number()
    .min(1000)
    .default(600_000)
    .describe("Timeout in ms"),
  moleculeScenario: z
    .string()
    .optional()
    .describe("Molecule scenario name"),
  moleculePhase: z
    .enum(["create", "converge", "verify", "destroy", "test"])
    .optional()
    .describe("Specific Molecule phase instead of full lifecycle"),
  testinfraHost: z
    .string()
    .optional()
    .describe("Testinfra --hosts value (default: localhost)"),
  extraArgs: z
    .array(z.string())
    .optional()
    .describe("Additional CLI arguments"),
});

type BoxerTestInput = z.infer<typeof boxerTestSchema>;

export async function boxerTest(input: BoxerTestInput) {
  try {
    // Check framework is installed
    const status = await checkInstalled(input.name, input.framework);
    if (!status.installed) {
      throw new BoxerError(
        `${input.framework} is not installed in VM "${input.name}". Run boxer_test_setup first.`,
        "FRAMEWORK_NOT_INSTALLED"
      );
    }

    // Build command
    let command: string;
    switch (input.framework) {
      case "testinfra":
        command = buildTestinfraCommand(input.testPath, {
          host: input.testinfraHost,
          extraArgs: input.extraArgs,
        });
        break;
      case "beakerlib":
        command = buildBeakerlibCommand(input.testPath, {
          extraArgs: input.extraArgs,
        });
        break;
      case "molecule":
        command = buildMoleculeCommand(input.testPath, {
          scenario: input.moleculeScenario,
          phase: input.moleculePhase,
          extraArgs: input.extraArgs,
        });
        break;
    }

    // Execute in VM
    const result = await limaShell(input.name, command, input.timeout);

    // Parse results
    let testResult: TestResult;
    switch (input.framework) {
      case "testinfra":
        testResult = parseTestinfraOutput(result.stdout, result.stderr, result.exitCode);
        break;
      case "beakerlib":
        testResult = parseBeakerlibOutput(result.stdout, result.stderr, result.exitCode);
        break;
      case "molecule":
        testResult = parseMoleculeOutput(result.stdout, result.stderr, result.exitCode);
        break;
    }

    // Format output
    const output = formatTestResult(testResult);

    return {
      content: [
        {
          type: "text" as const,
          text: output,
        },
      ],
      ...(testResult.passed ? {} : { isError: true as const }),
    };
  } catch (error) {
    return formatToolError(error);
  }
}

function formatTestResult(result: TestResult): string {
  const lines: string[] = [];

  // Header
  lines.push(result.passed ? "PASSED" : "FAILED");
  lines.push(`Framework: ${result.framework}`);
  lines.push(`Summary: ${result.summary}`);
  lines.push("");

  // Per-test table
  if (result.tests.length > 0) {
    lines.push("Tests:");
    for (const test of result.tests) {
      const icon = test.status === "passed" ? "[PASS]"
        : test.status === "failed" ? "[FAIL]"
        : test.status === "skipped" ? "[SKIP]"
        : "[ERR ]";
      lines.push(`  ${icon} ${test.name}`);
      if (test.message) {
        lines.push(`         ${test.message}`);
      }
    }
    lines.push("");
  }

  // Truncated raw output (last 100 lines)
  const rawLines = result.rawOutput.split("\n");
  if (rawLines.length > 100) {
    lines.push(`Raw output (last 100 of ${rawLines.length} lines):`);
    lines.push(rawLines.slice(-100).join("\n"));
  } else {
    lines.push("Raw output:");
    lines.push(result.rawOutput);
  }

  return lines.join("\n");
}

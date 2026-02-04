import type { TestResult, TestCase } from "../types.js";
import { parseTestinfraOutput } from "./testinfra-parser.js";

export function parseMoleculeOutput(
  stdout: string,
  stderr: string,
  exitCode: number
): TestResult {
  const rawOutput = [stdout, stderr].filter(Boolean).join("\n");

  // Split output by Molecule action markers (e.g. --> Action: converge)
  const sections = rawOutput.split(/^--> /m);

  // Check for converge failures via Ansible PLAY RECAP
  let convergeFailed = false;
  let convergeError = "";
  for (const section of sections) {
    if (!section.startsWith("Action: converge") && !section.includes("Converging")) continue;
    const recapMatch = section.match(/PLAY RECAP\s+\*+\s*\n([\s\S]*?)(?:\n\n|\n$|$)/);
    if (recapMatch) {
      const recapLine = recapMatch[1];
      const failedMatch = recapLine.match(/failed=(\d+)/);
      if (failedMatch && parseInt(failedMatch[1], 10) > 0) {
        convergeFailed = true;
        convergeError = recapLine.trim();
      }
    }
  }

  if (convergeFailed) {
    return {
      framework: "molecule",
      passed: false,
      summary: `Converge failed: ${convergeError}`,
      total: 0,
      passedCount: 0,
      failedCount: 1,
      skippedCount: 0,
      errorCount: 0,
      tests: [
        {
          name: "converge",
          status: "failed",
          message: convergeError,
        },
      ],
      rawOutput,
    };
  }

  // Look for verify phase and delegate to testinfra parser
  let verifyOutput = "";
  for (const section of sections) {
    if (section.startsWith("Action: verify") || section.includes("Verifying")) {
      verifyOutput = section;
      break;
    }
  }

  // Check for verifier success/failure markers
  const verifierSuccess = rawOutput.includes("Verifier completed successfully");
  const verifierFailed = rawOutput.includes("An error occurred during the test sequence");

  if (verifyOutput) {
    const result = parseTestinfraOutput(verifyOutput, "", exitCode);
    // Override framework to molecule
    result.framework = "molecule";
    result.rawOutput = rawOutput;
    // If verifier explicitly completed successfully, trust that
    if (verifierSuccess) {
      result.passed = true;
    }
    return result;
  }

  // Fallback: no verify phase parsed, just report overall pass/fail
  const tests: TestCase[] = [];

  // Check all action phases for failures
  const actionPhases = ["create", "converge", "verify", "destroy"];
  for (const phase of actionPhases) {
    const phaseSection = sections.find(
      (s) => s.startsWith(`Action: ${phase}`) || s.toLowerCase().includes(phase)
    );
    if (phaseSection) {
      const phaseFailed = phaseSection.includes("failed=") &&
        !phaseSection.includes("failed=0");
      tests.push({
        name: phase,
        status: phaseFailed ? "failed" : "passed",
      });
    }
  }

  const passedCount = tests.filter((t) => t.status === "passed").length;
  const failedCount = tests.filter((t) => t.status === "failed").length;
  const total = tests.length;

  const summaryParts: string[] = [];
  if (passedCount) summaryParts.push(`${passedCount} passed`);
  if (failedCount) summaryParts.push(`${failedCount} failed`);

  return {
    framework: "molecule",
    passed: exitCode === 0,
    summary: summaryParts.join(", ") || (exitCode === 0 ? "passed" : "failed"),
    total,
    passedCount,
    failedCount,
    skippedCount: 0,
    errorCount: 0,
    tests,
    rawOutput,
  };
}

import type { AutopkgtestResult, AutopkgtestCase, AutopkgtestStatus } from "./autopkgtest-types.js";

const TEST_RESULT_REGEX = /^(\S+)\s+(PASS|FAIL|SKIP|FLAKY)(?:\s+(.*))?$/;
const DURATION_REGEX = /duration:\s*([\d.]+)s/;

export function parseAutopkgtestOutput(
  stdout: string,
  stderr: string,
  exitCode: number,
  targetFile: string
): AutopkgtestResult {
  const rawOutput = [stdout, stderr].filter(Boolean).join("\n");
  const tests: AutopkgtestCase[] = [];
  const lines = rawOutput.split("\n");

  for (const line of lines) {
    const match = line.match(TEST_RESULT_REGEX);
    if (match) {
      const testCase: AutopkgtestCase = {
        name: match[1],
        status: match[2] as AutopkgtestStatus,
        message: match[3] || undefined,
      };

      // Try to extract duration
      if (match[3]) {
        const durMatch = match[3].match(DURATION_REGEX);
        if (durMatch) {
          testCase.durationSeconds = parseFloat(durMatch[1]);
        }
      }

      tests.push(testCase);
    }
  }

  const passedCount = tests.filter((t) => t.status === "PASS").length;
  const failedCount = tests.filter((t) => t.status === "FAIL").length;
  const skippedCount = tests.filter((t) => t.status === "SKIP").length;
  const total = tests.length;

  // Exit codes: 0=pass, 2=fail, 4=no tests, 8=broken testbed, 16=error
  const passed = exitCode === 0 && failedCount === 0;

  const summary =
    total === 0
      ? "No tests found"
      : `${total} tests: ${passedCount} passed, ${failedCount} failed, ${skippedCount} skipped`;

  return {
    passed,
    tests,
    total,
    passedCount,
    failedCount,
    skippedCount,
    summary,
    rawOutput,
    targetFile,
  };
}

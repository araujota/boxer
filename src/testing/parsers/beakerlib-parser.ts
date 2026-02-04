import type { TestResult, TestCase } from "../types.js";

export function parseBeakerlibOutput(
  stdout: string,
  stderr: string,
  exitCode: number
): TestResult {
  const rawOutput = [stdout, stderr].filter(Boolean).join("\n");
  const tests: TestCase[] = [];

  // Match assertion lines: :: [   PASS   ] :: Some assertion text
  const assertionRegex = /:: \[\s+(PASS|FAIL)\s+\] :: (.+)/g;
  let match: RegExpExecArray | null;
  while ((match = assertionRegex.exec(rawOutput)) !== null) {
    const status = match[1] === "PASS" ? "passed" : "failed";
    const name = match[2].trim();
    tests.push({ name, status });
  }

  // Match rlRun lines with expected vs actual exit codes
  // :: [   FAIL   ] :: Command 'some cmd' (Expected 0, got 1)
  const rlRunRegex = /:: \[\s+(PASS|FAIL)\s+\] :: Command '(.+?)' \(Expected (\d+), got (\d+)\)/g;
  while ((match = rlRunRegex.exec(rawOutput)) !== null) {
    const status = match[1] === "PASS" ? "passed" : "failed";
    const name = `Command: ${match[2]}`;
    const message = match[1] === "FAIL"
      ? `Expected exit code ${match[3]}, got ${match[4]}`
      : undefined;
    // Avoid duplicating if already captured by the assertion regex
    const existing = tests.find((t) => t.name === match![2].trim());
    if (!existing) {
      tests.push({ name, status, message });
    }
  }

  // Match overall result: OVERALL RESULT: PASS or OVERALL RESULT: FAIL
  const overallMatch = rawOutput.match(/OVERALL RESULT:\s+(PASS|FAIL)/);

  // Match duration: Duration: 42s
  const durationMatch = rawOutput.match(/Duration:\s+(\d+)s/);
  const durationSeconds = durationMatch ? parseInt(durationMatch[1], 10) : undefined;

  const passedCount = tests.filter((t) => t.status === "passed").length;
  const failedCount = tests.filter((t) => t.status === "failed").length;
  const total = tests.length;

  const summaryParts: string[] = [];
  if (passedCount) summaryParts.push(`${passedCount} passed`);
  if (failedCount) summaryParts.push(`${failedCount} failed`);
  const summary = summaryParts.join(", ") + (durationSeconds != null ? ` in ${durationSeconds}s` : "");

  // Ground truth: exitCode === 0, but also consider OVERALL RESULT if present
  const passed = exitCode === 0 || (overallMatch?.[1] === "PASS" && exitCode === 0);

  return {
    framework: "beakerlib",
    passed,
    summary: summary || (passed ? "passed" : "failed"),
    total,
    passedCount,
    failedCount,
    skippedCount: 0,
    errorCount: 0,
    durationSeconds,
    tests,
    rawOutput,
  };
}

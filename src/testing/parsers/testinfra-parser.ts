import type { TestResult, TestCase } from "../types.js";

export function parseTestinfraOutput(
  stdout: string,
  stderr: string,
  exitCode: number
): TestResult {
  const rawOutput = [stdout, stderr].filter(Boolean).join("\n");
  const tests: TestCase[] = [];

  // Parse per-test lines: test_file.py::test_name PASSED/FAILED/SKIPPED/ERROR
  const testLineRegex = /^(.+?)::(\S+)\s+(PASSED|FAILED|SKIPPED|ERROR)/gm;
  let match: RegExpExecArray | null;
  while ((match = testLineRegex.exec(rawOutput)) !== null) {
    const name = `${match[1]}::${match[2]}`;
    const status = match[3].toLowerCase() as TestCase["status"];
    tests.push({ name, status });
  }

  // Extract failure messages from FAILURES section
  const failureSection = rawOutput.match(/={3,}\s+FAILURES\s+={3,}([\s\S]*?)(?:={3,}\s+(?:short test summary|ERRORS)|$)/);
  if (failureSection) {
    const failureBlocks = failureSection[1].split(/_{3,}\s+/);
    for (const block of failureBlocks) {
      const nameMatch = block.match(/^(\S+)/);
      if (!nameMatch) continue;
      const failedTest = tests.find(
        (t) => t.status === "failed" && t.name.endsWith(nameMatch[1])
      );
      if (failedTest) {
        const assertionMatch = block.match(/(?:AssertionError|assert\s+.+|E\s+.+)/m);
        if (assertionMatch) {
          failedTest.message = assertionMatch[0].trim();
        }
      }
    }
  }

  // Parse summary line: === 5 passed, 1 failed in 2.34s ===
  const summaryRegex = /={3,}\s+(.*?)\s+in\s+(\d+\.?\d*)s\s+={3,}/;
  const summaryMatch = rawOutput.match(summaryRegex);

  let passedCount = 0;
  let failedCount = 0;
  let skippedCount = 0;
  let errorCount = 0;
  let durationSeconds: number | undefined;

  if (summaryMatch) {
    const summaryText = summaryMatch[1];
    durationSeconds = parseFloat(summaryMatch[2]);

    const passedMatch = summaryText.match(/(\d+)\s+passed/);
    const failedMatch = summaryText.match(/(\d+)\s+failed/);
    const skippedMatch = summaryText.match(/(\d+)\s+skipped/);
    const errorMatch = summaryText.match(/(\d+)\s+error/);

    if (passedMatch) passedCount = parseInt(passedMatch[1], 10);
    if (failedMatch) failedCount = parseInt(failedMatch[1], 10);
    if (skippedMatch) skippedCount = parseInt(skippedMatch[1], 10);
    if (errorMatch) errorCount = parseInt(errorMatch[1], 10);
  } else {
    // Fall back to counting parsed test lines
    passedCount = tests.filter((t) => t.status === "passed").length;
    failedCount = tests.filter((t) => t.status === "failed").length;
    skippedCount = tests.filter((t) => t.status === "skipped").length;
    errorCount = tests.filter((t) => t.status === "error").length;
  }

  const total = passedCount + failedCount + skippedCount + errorCount;
  const summaryParts: string[] = [];
  if (passedCount) summaryParts.push(`${passedCount} passed`);
  if (failedCount) summaryParts.push(`${failedCount} failed`);
  if (skippedCount) summaryParts.push(`${skippedCount} skipped`);
  if (errorCount) summaryParts.push(`${errorCount} errors`);
  const summary = summaryParts.join(", ") + (durationSeconds != null ? ` in ${durationSeconds}s` : "");

  return {
    framework: "testinfra",
    passed: exitCode === 0,
    summary: summary || (exitCode === 0 ? "passed" : "failed"),
    total,
    passedCount,
    failedCount,
    skippedCount,
    errorCount,
    durationSeconds,
    tests,
    rawOutput,
  };
}

export type TestFramework = "testinfra" | "beakerlib" | "molecule";

export interface TestResult {
  framework: TestFramework;
  passed: boolean;
  summary: string;
  total: number;
  passedCount: number;
  failedCount: number;
  skippedCount: number;
  errorCount: number;
  durationSeconds?: number;
  tests: TestCase[];
  rawOutput: string;
}

export interface TestCase {
  name: string;
  status: "passed" | "failed" | "skipped" | "error";
  message?: string;
}

export interface FrameworkInstallStatus {
  framework: TestFramework;
  installed: boolean;
  version?: string;
}

export interface MoleculeScaffoldOptions {
  scenarioName: string;
  projectDir: string;
  packageName?: string;
  includeTestinfra: boolean;
}

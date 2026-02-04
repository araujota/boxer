export type AutopkgtestStatus = "PASS" | "FAIL" | "SKIP" | "FLAKY";

export interface AutopkgtestCase {
  name: string;
  status: AutopkgtestStatus;
  message?: string;
  durationSeconds?: number;
}

export interface AutopkgtestResult {
  passed: boolean;
  tests: AutopkgtestCase[];
  total: number;
  passedCount: number;
  failedCount: number;
  skippedCount: number;
  summary: string;
  rawOutput: string;
  targetFile: string;
}

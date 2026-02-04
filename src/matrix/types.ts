export interface MatrixTarget {
  distro: string;
  version: string;
  arch?: string;
}

export interface MatrixTestResult {
  target: MatrixTarget;
  vmName: string;
  success: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  error?: string;
}

export interface MatrixResult {
  targets: MatrixTarget[];
  results: MatrixTestResult[];
  allPassed: boolean;
  summary: string;
}

export type LintianSeverity =
  | "error"
  | "warning"
  | "info"
  | "pedantic"
  | "experimental"
  | "override";

export interface LintianTag {
  severity: LintianSeverity;
  package: string;
  tagName: string;
  extra: string;
  description?: string;
}

export interface LintianResult {
  passed: boolean;
  tags: LintianTag[];
  errorCount: number;
  warningCount: number;
  infoCount: number;
  pedanticCount: number;
  summary: string;
  rawOutput: string;
  targetFile: string;
}

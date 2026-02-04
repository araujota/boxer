import type { LintianResult, LintianTag, LintianSeverity } from "./types.js";

const SEVERITY_MAP: Record<string, LintianSeverity> = {
  E: "error",
  W: "warning",
  I: "info",
  P: "pedantic",
  X: "experimental",
  O: "override",
};

const TAG_LINE_REGEX = /^([EWIPXO]):\s+(\S+):\s+(\S+)(?:\s+(.*))?$/;
const DESCRIPTION_LINE_REGEX = /^N:\s+(.*)$/;

export function parseLintianOutput(
  stdout: string,
  stderr: string,
  exitCode: number,
  targetFile: string
): LintianResult {
  const rawOutput = [stdout, stderr].filter(Boolean).join("\n");
  const tags: LintianTag[] = [];
  const lines = rawOutput.split("\n");

  let lastTag: LintianTag | undefined;

  for (const line of lines) {
    const tagMatch = line.match(TAG_LINE_REGEX);
    if (tagMatch) {
      const tag: LintianTag = {
        severity: SEVERITY_MAP[tagMatch[1]] ?? "info",
        package: tagMatch[2],
        tagName: tagMatch[3],
        extra: tagMatch[4] ?? "",
      };
      tags.push(tag);
      lastTag = tag;
      continue;
    }

    // Inline description from -i flag (N: lines)
    const descMatch = line.match(DESCRIPTION_LINE_REGEX);
    if (descMatch && lastTag) {
      if (lastTag.description) {
        lastTag.description += " " + descMatch[1];
      } else {
        lastTag.description = descMatch[1];
      }
    }
  }

  const errorCount = tags.filter((t) => t.severity === "error").length;
  const warningCount = tags.filter((t) => t.severity === "warning").length;
  const infoCount = tags.filter((t) => t.severity === "info").length;
  const pedanticCount = tags.filter((t) => t.severity === "pedantic").length;

  const passed = exitCode === 0 && errorCount === 0;
  const summary = `${tags.length} tags: ${errorCount}E ${warningCount}W ${infoCount}I ${pedanticCount}P`;

  return {
    passed,
    tags,
    errorCount,
    warningCount,
    infoCount,
    pedanticCount,
    summary,
    rawOutput,
    targetFile,
  };
}

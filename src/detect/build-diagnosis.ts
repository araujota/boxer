export type FailureCategory =
  | "missing-build-dep"
  | "compilation-error"
  | "linker-error"
  | "test-failure"
  | "quilt-patch-failure"
  | "cmake-error"
  | "meson-error"
  | "permission-error"
  | "disk-space"
  | "timeout"
  | "unknown";

export interface BuildDiagnosis {
  category: FailureCategory;
  summary: string;
  details: string[];
  suggestedFix?: string;
  relevantLines: string[];
}

interface DiagnosticPattern {
  pattern: RegExp;
  category: FailureCategory;
  summary: string;
  suggestedFix?: (match: RegExpMatchArray) => string;
}

const DIAGNOSTIC_PATTERNS: DiagnosticPattern[] = [
  {
    pattern: /dpkg-checkbuilddeps:\s+Unmet build dependencies:\s+(.+)/,
    category: "missing-build-dep",
    summary: "Unmet build dependencies",
    suggestedFix: (m) => `sudo apt-get install -y ${m[1].replace(/\s*\([^)]*\)/g, "").replace(/\|[^,]*/g, "").trim()}`,
  },
  {
    pattern: /E: Unable to locate package\s+(\S+)/,
    category: "missing-build-dep",
    summary: "Package not found in apt repositories",
    suggestedFix: () => "sudo apt-get update && retry build",
  },
  {
    pattern: /error:\s+.*undefined reference to/,
    category: "linker-error",
    summary: "Linker error: undefined reference",
    suggestedFix: () => "Check Build-Depends for missing library -dev packages",
  },
  {
    pattern: /ld:\s+cannot find\s+-l(\S+)/,
    category: "linker-error",
    summary: "Linker cannot find library",
    suggestedFix: (m) => `apt-cache search lib${m[1]} | grep -i dev`,
  },
  {
    pattern: /fatal error:\s+(\S+\.h):\s+No such file or directory/,
    category: "compilation-error",
    summary: "Missing header file",
    suggestedFix: (m) => `apt-file search ${m[1]}`,
  },
  {
    pattern: /error:\s+.*\.(c|cpp|cc|cxx|h|hpp):\d+:\d+:/,
    category: "compilation-error",
    summary: "Compilation error in source file",
  },
  {
    pattern: /dh_auto_test.*returned exit code/,
    category: "test-failure",
    summary: "Test suite failed during build",
    suggestedFix: () => "DEB_BUILD_OPTIONS=nocheck dpkg-buildpackage -us -uc",
  },
  {
    pattern: /make.*test.*Error\s+\d+/,
    category: "test-failure",
    summary: "Test suite failed via make",
    suggestedFix: () => "DEB_BUILD_OPTIONS=nocheck dpkg-buildpackage -us -uc",
  },
  {
    pattern: /quilt push.*failed/i,
    category: "quilt-patch-failure",
    summary: "Quilt patch application failed",
    suggestedFix: () => "quilt push -f && quilt refresh",
  },
  {
    pattern: /Patch .* does not apply/,
    category: "quilt-patch-failure",
    summary: "Patch does not apply cleanly",
    suggestedFix: () => "quilt push -f && quilt refresh",
  },
  {
    pattern: /CMake Error/,
    category: "cmake-error",
    summary: "CMake configuration or build error",
  },
  {
    pattern: /Could NOT find\s+(\S+)/,
    category: "cmake-error",
    summary: "CMake cannot find required package",
    suggestedFix: (m) => `apt-cache search ${m[1].toLowerCase()} | grep -i dev`,
  },
  {
    pattern: /meson\.build:\d+:\d+:\s+ERROR/,
    category: "meson-error",
    summary: "Meson build system error",
  },
  {
    pattern: /Dependency\s+"([^"]+)"\s+not found/,
    category: "meson-error",
    summary: "Meson dependency not found",
    suggestedFix: (m) => `apt-cache search ${m[1]} | grep -i dev`,
  },
  {
    pattern: /Permission denied/,
    category: "permission-error",
    summary: "Permission denied during build",
    suggestedFix: () => "Check file permissions in source tree",
  },
  {
    pattern: /No space left on device/,
    category: "disk-space",
    summary: "Disk space exhausted",
    suggestedFix: () => "Increase VM disk size or clean build artifacts",
  },
  {
    pattern: /timed? ?out|TIMEOUT/i,
    category: "timeout",
    summary: "Build timed out",
    suggestedFix: () => "Increase buildTimeoutMs or use DEB_BUILD_OPTIONS=nocheck",
  },
];

export function diagnoseBuildFailure(output: string): BuildDiagnosis {
  const lines = output.split("\n");
  const relevantLines: string[] = [];
  let bestMatch: { pattern: DiagnosticPattern; match: RegExpMatchArray } | undefined;

  for (const line of lines) {
    for (const diag of DIAGNOSTIC_PATTERNS) {
      const match = line.match(diag.pattern);
      if (match) {
        relevantLines.push(line.trim());
        if (!bestMatch) {
          bestMatch = { pattern: diag, match };
        }
      }
    }
  }

  // Also grab lines containing "error" or "Error" for context
  const errorLines = lines
    .filter((l) => /\berror\b/i.test(l) && !relevantLines.includes(l.trim()))
    .slice(0, 5)
    .map((l) => l.trim());
  relevantLines.push(...errorLines);

  if (!bestMatch) {
    return {
      category: "unknown",
      summary: "Build failed with unknown error",
      details: relevantLines.length > 0 ? relevantLines : ["No recognizable error pattern found"],
      relevantLines: relevantLines.slice(0, 20),
    };
  }

  return {
    category: bestMatch.pattern.category,
    summary: bestMatch.pattern.summary,
    details: relevantLines,
    suggestedFix: bestMatch.pattern.suggestedFix?.(bestMatch.match),
    relevantLines: relevantLines.slice(0, 20),
  };
}

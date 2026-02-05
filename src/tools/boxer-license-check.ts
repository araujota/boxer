import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerLicenseCheckSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  projectDir: z.string().min(1).describe("Path to the package source directory"),
  format: z
    .enum(["spdx", "debian", "rpm"])
    .default("spdx")
    .describe("License format to validate against"),
  strict: z.boolean().default(false).describe("Fail on any non-SPDX-compliant license"),
  checkFiles: z.boolean().default(true).describe("Scan source files for license headers"),
  timeout: z.number().default(120_000).describe("Timeout in milliseconds"),
});

type BoxerLicenseCheckInput = z.infer<typeof boxerLicenseCheckSchema>;

export interface LicenseInfo {
  license: string;
  spdxId?: string;
  isValid: boolean;
  source: "debian-copyright" | "spec-file" | "file-header" | "license-file";
  filePath?: string;
}

export interface LicenseIssue {
  severity: "error" | "warning" | "info";
  message: string;
  license?: string;
  suggestion?: string;
}

export interface LicenseCheckResult {
  valid: boolean;
  licenses: LicenseInfo[];
  issues: LicenseIssue[];
  spdxExpression?: string;
  packageLicense?: string;
  summary: string;
}

// Common SPDX license identifiers
const SPDX_LICENSES = new Set([
  "MIT", "Apache-2.0", "GPL-2.0-only", "GPL-2.0-or-later", "GPL-3.0-only", "GPL-3.0-or-later",
  "LGPL-2.1-only", "LGPL-2.1-or-later", "LGPL-3.0-only", "LGPL-3.0-or-later",
  "BSD-2-Clause", "BSD-3-Clause", "ISC", "MPL-2.0", "AGPL-3.0-only", "AGPL-3.0-or-later",
  "Unlicense", "CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "Zlib", "BSL-1.0",
  "Artistic-2.0", "EPL-2.0", "EUPL-1.2", "PostgreSQL", "Python-2.0", "Ruby",
]);

// Map common Debian license names to SPDX
const DEBIAN_TO_SPDX: Record<string, string> = {
  "Apache-2.0": "Apache-2.0",
  "Artistic": "Artistic-2.0",
  "BSD-2-clause": "BSD-2-Clause",
  "BSD-3-clause": "BSD-3-Clause",
  "CC-BY-3.0": "CC-BY-3.0",
  "CC-BY-4.0": "CC-BY-4.0",
  "CC-BY-SA-3.0": "CC-BY-SA-3.0",
  "CC-BY-SA-4.0": "CC-BY-SA-4.0",
  "CC0-1.0": "CC0-1.0",
  "Expat": "MIT",
  "GPL-2": "GPL-2.0-only",
  "GPL-2+": "GPL-2.0-or-later",
  "GPL-3": "GPL-3.0-only",
  "GPL-3+": "GPL-3.0-or-later",
  "ISC": "ISC",
  "LGPL-2.1": "LGPL-2.1-only",
  "LGPL-2.1+": "LGPL-2.1-or-later",
  "LGPL-3": "LGPL-3.0-only",
  "LGPL-3+": "LGPL-3.0-or-later",
  "MIT": "MIT",
  "MPL-2.0": "MPL-2.0",
  "public-domain": "Unlicense",
  "Zlib": "Zlib",
};

export async function boxerLicenseCheck(input: BoxerLicenseCheckInput) {
  try {
    const result = await performLicenseCheck(input);

    return {
      content: [
        {
          type: "text" as const,
          text: formatLicenseCheckResult(result),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

async function performLicenseCheck(input: BoxerLicenseCheckInput): Promise<LicenseCheckResult> {
  const licenses: LicenseInfo[] = [];
  const issues: LicenseIssue[] = [];

  // Detect package type and extract license
  const debCopyrightExists = await limaShell(
    input.name,
    `test -f "${input.projectDir}/debian/copyright" && echo "exists"`,
    10_000
  );

  const specFileResult = await limaShell(
    input.name,
    `ls "${input.projectDir}"/*.spec 2>/dev/null | head -1`,
    10_000
  );

  let packageLicense: string | undefined;

  if (debCopyrightExists.stdout.includes("exists")) {
    // Parse debian/copyright
    const copyrightResult = await limaShell(
      input.name,
      `cat "${input.projectDir}/debian/copyright"`,
      30_000
    );

    if (copyrightResult.exitCode === 0) {
      const parsed = parseDebianCopyright(copyrightResult.stdout);
      licenses.push(...parsed.licenses);
      issues.push(...parsed.issues);
      packageLicense = parsed.mainLicense;
    }
  } else if (specFileResult.stdout.trim()) {
    // Parse RPM spec file
    const specFile = specFileResult.stdout.trim();
    const specResult = await limaShell(
      input.name,
      `cat "${specFile}"`,
      30_000
    );

    if (specResult.exitCode === 0) {
      const parsed = parseSpecLicense(specResult.stdout);
      licenses.push(...parsed.licenses);
      issues.push(...parsed.issues);
      packageLicense = parsed.mainLicense;
    }
  } else {
    issues.push({
      severity: "error",
      message: "No debian/copyright or .spec file found",
      suggestion: "Create a debian/copyright file or add License: tag to spec file",
    });
  }

  // Optionally scan source files for license headers
  if (input.checkFiles) {
    const fileResult = await scanSourceFiles(input.name, input.projectDir);
    licenses.push(...fileResult.licenses);
    issues.push(...fileResult.issues);
  }

  // Check for LICENSE/COPYING files
  const licenseFileResult = await limaShell(
    input.name,
    `ls "${input.projectDir}"/{LICENSE,COPYING,LICENSE.txt,COPYING.txt,LICENSE.md} 2>/dev/null | head -1`,
    10_000
  );

  if (licenseFileResult.stdout.trim()) {
    const licenseFile = licenseFileResult.stdout.trim();
    const fileContent = await limaShell(
      input.name,
      `head -20 "${licenseFile}"`,
      10_000
    );
    const detected = detectLicenseFromContent(fileContent.stdout);
    if (detected) {
      licenses.push({
        license: detected.license,
        spdxId: detected.spdxId,
        isValid: detected.isValid,
        source: "license-file",
        filePath: licenseFile,
      });
    }
  }

  // Validate and build SPDX expression
  const spdxExpression = buildSpdxExpression(licenses);
  const valid = issues.filter((i) => i.severity === "error").length === 0 &&
    (input.strict ? licenses.every((l) => l.isValid) : true);

  // Generate summary
  const uniqueLicenses = [...new Set(licenses.map((l) => l.spdxId || l.license))];
  const summary = valid
    ? `License check passed. Found ${uniqueLicenses.length} unique license(s): ${uniqueLicenses.join(", ")}`
    : `License check failed with ${issues.filter((i) => i.severity === "error").length} error(s)`;

  return {
    valid,
    licenses,
    issues,
    spdxExpression,
    packageLicense,
    summary,
  };
}

function parseDebianCopyright(content: string): {
  licenses: LicenseInfo[];
  issues: LicenseIssue[];
  mainLicense?: string;
} {
  const licenses: LicenseInfo[] = [];
  const issues: LicenseIssue[] = [];
  let mainLicense: string | undefined;

  // Check format
  const formatMatch = content.match(/^Format:\s*(.+)$/m);
  if (!formatMatch) {
    issues.push({
      severity: "warning",
      message: "debian/copyright is not in DEP-5 machine-readable format",
      suggestion: "Consider converting to DEP-5 format (https://www.debian.org/doc/packaging-manuals/copyright-format/1.0/)",
    });
  }

  // Extract License: fields
  const licenseMatches = content.matchAll(/^License:\s*(.+)$/gm);
  for (const match of licenseMatches) {
    const license = match[1].trim();
    const spdxId = DEBIAN_TO_SPDX[license] || (SPDX_LICENSES.has(license) ? license : undefined);

    if (!mainLicense) mainLicense = license;

    licenses.push({
      license,
      spdxId,
      isValid: !!spdxId || SPDX_LICENSES.has(license),
      source: "debian-copyright",
    });

    if (!spdxId && !SPDX_LICENSES.has(license)) {
      issues.push({
        severity: "warning",
        message: `License "${license}" is not a recognized SPDX identifier`,
        license,
        suggestion: DEBIAN_TO_SPDX[license]
          ? `Use "${DEBIAN_TO_SPDX[license]}" for SPDX compliance`
          : "Check https://spdx.org/licenses/ for valid identifiers",
      });
    }
  }

  // Check for Files: sections
  const filesMatches = content.matchAll(/^Files:\s*(.+)$/gm);
  let hasFilesSections = false;
  for (const match of filesMatches) {
    hasFilesSections = true;
  }

  if (!hasFilesSections && formatMatch) {
    issues.push({
      severity: "warning",
      message: "DEP-5 copyright file has no Files: sections",
      suggestion: "Add Files: sections to specify which files are covered by which licenses",
    });
  }

  return { licenses, issues, mainLicense };
}

function parseSpecLicense(content: string): {
  licenses: LicenseInfo[];
  issues: LicenseIssue[];
  mainLicense?: string;
} {
  const licenses: LicenseInfo[] = [];
  const issues: LicenseIssue[] = [];
  let mainLicense: string | undefined;

  // Extract License: tag
  const licenseMatch = content.match(/^License:\s*(.+)$/m);
  if (licenseMatch) {
    const license = licenseMatch[1].trim();
    mainLicense = license;

    // RPM uses SPDX expressions directly (Fedora requirement)
    const isValidSpdx = SPDX_LICENSES.has(license) ||
      /^[A-Za-z0-9.-]+(\s+(AND|OR|WITH)\s+[A-Za-z0-9.-]+)*$/.test(license);

    licenses.push({
      license,
      spdxId: isValidSpdx ? license : undefined,
      isValid: isValidSpdx,
      source: "spec-file",
    });

    if (!isValidSpdx) {
      issues.push({
        severity: "warning",
        message: `License "${license}" may not be a valid SPDX expression`,
        license,
        suggestion: "Use SPDX license identifiers (https://spdx.org/licenses/)",
      });
    }
  } else {
    issues.push({
      severity: "error",
      message: "No License: tag found in spec file",
      suggestion: "Add a License: tag with a valid SPDX identifier",
    });
  }

  return { licenses, issues, mainLicense };
}

async function scanSourceFiles(
  vmName: string,
  projectDir: string
): Promise<{ licenses: LicenseInfo[]; issues: LicenseIssue[] }> {
  const licenses: LicenseInfo[] = [];
  const issues: LicenseIssue[] = [];

  // Use licensecheck if available
  const checkResult = await limaShell(vmName, "which licensecheck", 10_000);
  if (checkResult.exitCode === 0) {
    const scanResult = await limaShell(
      vmName,
      `cd "${projectDir}" && licensecheck -r --copyright . 2>/dev/null | head -50`,
      60_000
    );

    if (scanResult.exitCode === 0) {
      const lines = scanResult.stdout.split("\n");
      for (const line of lines) {
        const match = line.match(/^(.+?):\s*(.+)$/);
        if (match) {
          const [, filePath, license] = match;
          if (license && license !== "UNKNOWN" && !license.includes("*No copyright*")) {
            const normalized = normalizeLicense(license);
            licenses.push({
              license: normalized.license,
              spdxId: normalized.spdxId,
              isValid: normalized.isValid,
              source: "file-header",
              filePath: filePath.trim(),
            });
          }
        }
      }
    }
  }

  return { licenses, issues };
}

function detectLicenseFromContent(content: string): { license: string; spdxId?: string; isValid: boolean } | null {
  const lower = content.toLowerCase();

  if (lower.includes("mit license") || lower.includes("permission is hereby granted, free of charge")) {
    return { license: "MIT", spdxId: "MIT", isValid: true };
  }
  if (lower.includes("apache license") && lower.includes("2.0")) {
    return { license: "Apache-2.0", spdxId: "Apache-2.0", isValid: true };
  }
  if (lower.includes("gnu general public license") && lower.includes("version 3")) {
    return { license: "GPL-3.0", spdxId: "GPL-3.0-or-later", isValid: true };
  }
  if (lower.includes("gnu general public license") && lower.includes("version 2")) {
    return { license: "GPL-2.0", spdxId: "GPL-2.0-or-later", isValid: true };
  }
  if (lower.includes("bsd") && lower.includes("3-clause")) {
    return { license: "BSD-3-Clause", spdxId: "BSD-3-Clause", isValid: true };
  }
  if (lower.includes("bsd") && lower.includes("2-clause")) {
    return { license: "BSD-2-Clause", spdxId: "BSD-2-Clause", isValid: true };
  }
  if (lower.includes("isc license")) {
    return { license: "ISC", spdxId: "ISC", isValid: true };
  }

  return null;
}

function normalizeLicense(license: string): { license: string; spdxId?: string; isValid: boolean } {
  const clean = license.trim();
  const spdxId = DEBIAN_TO_SPDX[clean] || (SPDX_LICENSES.has(clean) ? clean : undefined);

  return {
    license: clean,
    spdxId,
    isValid: !!spdxId,
  };
}

function buildSpdxExpression(licenses: LicenseInfo[]): string | undefined {
  const uniqueSpdx = [...new Set(licenses.filter((l) => l.spdxId).map((l) => l.spdxId!))];
  if (uniqueSpdx.length === 0) return undefined;
  if (uniqueSpdx.length === 1) return uniqueSpdx[0];
  return uniqueSpdx.join(" AND ");
}

function formatLicenseCheckResult(result: LicenseCheckResult): string {
  const lines = [
    "## License Check Results",
    "",
    `**Status:** ${result.valid ? "PASSED" : "FAILED"}`,
    `**Summary:** ${result.summary}`,
  ];

  if (result.packageLicense) {
    lines.push(`**Package License:** ${result.packageLicense}`);
  }

  if (result.spdxExpression) {
    lines.push(`**SPDX Expression:** ${result.spdxExpression}`);
  }

  // Issues
  if (result.issues.length > 0) {
    lines.push("", "### Issues");

    const errors = result.issues.filter((i) => i.severity === "error");
    const warnings = result.issues.filter((i) => i.severity === "warning");
    const infos = result.issues.filter((i) => i.severity === "info");

    if (errors.length > 0) {
      lines.push("", "#### Errors");
      for (const issue of errors) {
        lines.push(`- ${issue.message}`);
        if (issue.suggestion) lines.push(`  - *Suggestion:* ${issue.suggestion}`);
      }
    }

    if (warnings.length > 0) {
      lines.push("", "#### Warnings");
      for (const issue of warnings) {
        lines.push(`- ${issue.message}`);
        if (issue.suggestion) lines.push(`  - *Suggestion:* ${issue.suggestion}`);
      }
    }

    if (infos.length > 0) {
      lines.push("", "#### Info");
      for (const issue of infos) {
        lines.push(`- ${issue.message}`);
      }
    }
  }

  // Licenses found
  if (result.licenses.length > 0) {
    lines.push("", "### Licenses Found");

    // Group by source
    const bySource = new Map<string, LicenseInfo[]>();
    for (const lic of result.licenses) {
      const existing = bySource.get(lic.source) || [];
      existing.push(lic);
      bySource.set(lic.source, existing);
    }

    for (const [source, lics] of bySource) {
      const sourceName = {
        "debian-copyright": "debian/copyright",
        "spec-file": "Spec File",
        "file-header": "Source Files",
        "license-file": "LICENSE File",
      }[source] || source;

      lines.push("", `#### ${sourceName}`);
      const unique = [...new Set(lics.map((l) => l.spdxId || l.license))];
      for (const lic of unique) {
        const isValid = lics.find((l) => (l.spdxId || l.license) === lic)?.isValid;
        lines.push(`- ${lic}${isValid ? "" : " (non-SPDX)"}`);
      }
    }
  }

  return lines.join("\n");
}

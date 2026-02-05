import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerAuditSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  projectDir: z.string().min(1).describe("Path to the package source directory"),
  format: z
    .enum(["deb", "rpm"])
    .optional()
    .describe("Package format (auto-detected if not specified)"),
  checkCVE: z.boolean().default(true).describe("Check for known CVEs in dependencies"),
  checkOutdated: z.boolean().default(true).describe("Check for outdated dependencies"),
  severityThreshold: z
    .enum(["low", "medium", "high", "critical"])
    .default("low")
    .describe("Minimum severity level to report"),
  timeout: z.number().default(180_000).describe("Timeout in milliseconds"),
});

type BoxerAuditInput = z.infer<typeof boxerAuditSchema>;

export interface CVEInfo {
  id: string;
  severity: "low" | "medium" | "high" | "critical";
  package: string;
  affectedVersions: string;
  fixedVersion?: string;
  summary: string;
  url?: string;
}

export interface OutdatedDep {
  name: string;
  currentVersion: string;
  latestVersion: string;
  type: "runtime" | "build";
}

export interface AuditResult {
  vulnerabilities: CVEInfo[];
  outdatedDeps: OutdatedDep[];
  riskScore: number;
  summary: string;
  scannedPackages: number;
  format: "deb" | "rpm";
}

export async function boxerAudit(input: BoxerAuditInput) {
  try {
    // Detect package format
    let format = input.format;
    if (!format) {
      const specCheck = await limaShell(
        input.name,
        `ls "${input.projectDir}"/*.spec 2>/dev/null | head -1`,
        10_000
      );
      format = specCheck.stdout.trim() ? "rpm" : "deb";
    }

    const result = await performAudit(input, format);

    return {
      content: [
        {
          type: "text" as const,
          text: formatAuditResult(result),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

async function performAudit(
  input: BoxerAuditInput,
  format: "deb" | "rpm"
): Promise<AuditResult> {
  const vulnerabilities: CVEInfo[] = [];
  const outdatedDeps: OutdatedDep[] = [];

  // Get dependencies list
  const deps = format === "deb"
    ? await getDebianDependencies(input.name, input.projectDir)
    : await getRpmDependencies(input.name, input.projectDir);

  // Check for CVEs using OSV.dev API
  if (input.checkCVE) {
    const cves = await checkOSVDatabase(input.name, deps, format);
    vulnerabilities.push(...filterBySeverity(cves, input.severityThreshold));
  }

  // Check for outdated packages
  if (input.checkOutdated) {
    const outdated = format === "deb"
      ? await checkDebianOutdated(input.name, deps)
      : await checkRpmOutdated(input.name, deps);
    outdatedDeps.push(...outdated);
  }

  // Calculate risk score (0-100)
  const riskScore = calculateRiskScore(vulnerabilities, outdatedDeps);

  // Generate summary
  const criticalCount = vulnerabilities.filter((v) => v.severity === "critical").length;
  const highCount = vulnerabilities.filter((v) => v.severity === "high").length;

  let summary: string;
  if (vulnerabilities.length === 0 && outdatedDeps.length === 0) {
    summary = "No security issues found";
  } else {
    const parts: string[] = [];
    if (vulnerabilities.length > 0) {
      parts.push(`${vulnerabilities.length} vulnerabilities (${criticalCount} critical, ${highCount} high)`);
    }
    if (outdatedDeps.length > 0) {
      parts.push(`${outdatedDeps.length} outdated dependencies`);
    }
    summary = `Found ${parts.join(", ")}`;
  }

  return {
    vulnerabilities,
    outdatedDeps,
    riskScore,
    summary,
    scannedPackages: deps.length,
    format,
  };
}

interface DependencyInfo {
  name: string;
  version?: string;
  type: "runtime" | "build";
}

async function getDebianDependencies(
  vmName: string,
  projectDir: string
): Promise<DependencyInfo[]> {
  const deps: DependencyInfo[] = [];

  // Parse debian/control for Build-Depends and Depends
  const controlResult = await limaShell(
    vmName,
    `cat "${projectDir}/debian/control"`,
    30_000
  );

  if (controlResult.exitCode === 0) {
    const content = controlResult.stdout;

    // Extract Build-Depends
    const buildDepsMatch = content.match(/Build-Depends:\s*([^]*?)(?=\n\w|$)/m);
    if (buildDepsMatch) {
      const buildDeps = parseDependencyList(buildDepsMatch[1]);
      for (const dep of buildDeps) {
        deps.push({ ...dep, type: "build" });
      }
    }

    // Extract Depends
    const depsMatch = content.match(/^Depends:\s*([^]*?)(?=\n\w|$)/m);
    if (depsMatch) {
      const runtimeDeps = parseDependencyList(depsMatch[1]);
      for (const dep of runtimeDeps) {
        deps.push({ ...dep, type: "runtime" });
      }
    }
  }

  return deps;
}

async function getRpmDependencies(
  vmName: string,
  projectDir: string
): Promise<DependencyInfo[]> {
  const deps: DependencyInfo[] = [];

  const specResult = await limaShell(
    vmName,
    `cat "${projectDir}"/*.spec 2>/dev/null`,
    30_000
  );

  if (specResult.exitCode === 0) {
    const content = specResult.stdout;

    // Extract BuildRequires
    const buildRequiresMatches = content.matchAll(/^BuildRequires:\s*(.+)$/gm);
    for (const match of buildRequiresMatches) {
      const parsed = parseRpmDependency(match[1]);
      for (const dep of parsed) {
        deps.push({ ...dep, type: "build" });
      }
    }

    // Extract Requires
    const requiresMatches = content.matchAll(/^Requires:\s*(.+)$/gm);
    for (const match of requiresMatches) {
      const parsed = parseRpmDependency(match[1]);
      for (const dep of parsed) {
        deps.push({ ...dep, type: "runtime" });
      }
    }
  }

  return deps;
}

function parseDependencyList(depString: string): DependencyInfo[] {
  const deps: DependencyInfo[] = [];
  const entries = depString.split(",");

  for (const entry of entries) {
    const clean = entry.trim().replace(/\n/g, " ");
    if (!clean) continue;

    // Handle alternatives (only take first)
    const alt = clean.split("|")[0].trim();

    // Parse "package (>= version)" format
    const match = alt.match(/^([a-z0-9][\w.+-]*)\s*(?:\(([<>=!]+)\s*([^)]+)\))?/i);
    if (match) {
      deps.push({
        name: match[1],
        version: match[3]?.trim(),
        type: "runtime",
      });
    }
  }

  return deps;
}

function parseRpmDependency(depString: string): DependencyInfo[] {
  const deps: DependencyInfo[] = [];
  const entries = depString.split(/[,\s]+/);

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i].trim();
    if (!entry || entry.startsWith("%") || [">=", "<=", "=", ">", "<"].includes(entry)) {
      continue;
    }

    // Check if next entries are version constraints
    let version: string | undefined;
    if (i + 2 < entries.length && [">=", "<=", "=", ">", "<"].includes(entries[i + 1])) {
      version = entries[i + 2];
      i += 2;
    }

    deps.push({
      name: entry,
      version,
      type: "runtime",
    });
  }

  return deps;
}

async function checkOSVDatabase(
  vmName: string,
  deps: DependencyInfo[],
  format: "deb" | "rpm"
): Promise<CVEInfo[]> {
  const vulnerabilities: CVEInfo[] = [];
  const ecosystem = format === "deb" ? "Debian" : "RedHat";

  // Use curl to query OSV.dev API (batch query for efficiency)
  for (const dep of deps.slice(0, 50)) { // Limit to first 50 for performance
    if (!dep.version) continue;

    const query = JSON.stringify({
      version: dep.version,
      package: {
        name: dep.name,
        ecosystem: ecosystem,
      },
    });

    const result = await limaShell(
      vmName,
      `curl -s -X POST "https://api.osv.dev/v1/query" -H "Content-Type: application/json" -d '${query.replace(/'/g, "'\\''")}'`,
      15_000
    );

    if (result.exitCode === 0 && result.stdout.trim()) {
      try {
        const response = JSON.parse(result.stdout);
        if (response.vulns && Array.isArray(response.vulns)) {
          for (const vuln of response.vulns) {
            vulnerabilities.push({
              id: vuln.id || "Unknown",
              severity: mapOSVSeverity(vuln.database_specific?.severity || vuln.severity),
              package: dep.name,
              affectedVersions: vuln.affected?.[0]?.ranges?.[0]?.events?.map((e: { introduced?: string; fixed?: string }) =>
                e.introduced ? `>=${e.introduced}` : e.fixed ? `<${e.fixed}` : ""
              ).filter(Boolean).join(", ") || "unknown",
              fixedVersion: vuln.affected?.[0]?.ranges?.[0]?.events?.find((e: { fixed?: string }) => e.fixed)?.fixed,
              summary: vuln.summary || vuln.details?.slice(0, 200) || "No description",
              url: vuln.references?.[0]?.url,
            });
          }
        }
      } catch {
        // Failed to parse response, skip
      }
    }
  }

  return vulnerabilities;
}

function mapOSVSeverity(severity: string | undefined): CVEInfo["severity"] {
  if (!severity) return "medium";
  const lower = severity.toLowerCase();
  if (lower.includes("critical")) return "critical";
  if (lower.includes("high")) return "high";
  if (lower.includes("medium") || lower.includes("moderate")) return "medium";
  return "low";
}

async function checkDebianOutdated(
  vmName: string,
  deps: DependencyInfo[]
): Promise<OutdatedDep[]> {
  const outdated: OutdatedDep[] = [];

  // Update package cache first
  await limaShell(vmName, "sudo apt-get update -qq", 60_000);

  for (const dep of deps.slice(0, 30)) { // Limit for performance
    const result = await limaShell(
      vmName,
      `apt-cache policy ${dep.name} 2>/dev/null | grep -E "(Installed|Candidate):"`,
      10_000
    );

    if (result.exitCode === 0) {
      const installed = result.stdout.match(/Installed:\s*(\S+)/)?.[1];
      const candidate = result.stdout.match(/Candidate:\s*(\S+)/)?.[1];

      if (installed && candidate && installed !== candidate && installed !== "(none)") {
        outdated.push({
          name: dep.name,
          currentVersion: installed,
          latestVersion: candidate,
          type: dep.type,
        });
      }
    }
  }

  return outdated;
}

async function checkRpmOutdated(
  vmName: string,
  deps: DependencyInfo[]
): Promise<OutdatedDep[]> {
  const outdated: OutdatedDep[] = [];

  // Check for updates using dnf
  const result = await limaShell(
    vmName,
    "dnf check-update -q 2>/dev/null || yum check-update -q 2>/dev/null",
    60_000
  );

  if (result.stdout) {
    const lines = result.stdout.split("\n");
    const depNames = new Set(deps.map((d) => d.name));

    for (const line of lines) {
      const match = line.match(/^(\S+)\s+(\S+)\s+(\S+)/);
      if (match) {
        const [, pkgName, newVersion] = match;
        // Strip arch suffix (e.g., .x86_64)
        const baseName = pkgName.replace(/\.\w+$/, "");
        if (depNames.has(baseName)) {
          const dep = deps.find((d) => d.name === baseName);
          outdated.push({
            name: baseName,
            currentVersion: dep?.version || "installed",
            latestVersion: newVersion,
            type: dep?.type || "runtime",
          });
        }
      }
    }
  }

  return outdated;
}

function filterBySeverity(
  vulnerabilities: CVEInfo[],
  threshold: "low" | "medium" | "high" | "critical"
): CVEInfo[] {
  const severityOrder = { low: 1, medium: 2, high: 3, critical: 4 };
  const thresholdValue = severityOrder[threshold];

  return vulnerabilities.filter((v) => severityOrder[v.severity] >= thresholdValue);
}

function calculateRiskScore(
  vulnerabilities: CVEInfo[],
  outdatedDeps: OutdatedDep[]
): number {
  let score = 0;

  // Vulnerability scoring
  for (const vuln of vulnerabilities) {
    switch (vuln.severity) {
      case "critical":
        score += 25;
        break;
      case "high":
        score += 15;
        break;
      case "medium":
        score += 5;
        break;
      case "low":
        score += 1;
        break;
    }
  }

  // Outdated deps add some risk
  score += outdatedDeps.length * 2;

  // Cap at 100
  return Math.min(100, score);
}

function formatAuditResult(result: AuditResult): string {
  const lines = [
    "## Security Audit Results",
    "",
    `**Risk Score:** ${result.riskScore}/100 ${getRiskEmoji(result.riskScore)}`,
    `**Summary:** ${result.summary}`,
    `**Packages Scanned:** ${result.scannedPackages}`,
    `**Format:** ${result.format === "deb" ? "Debian" : "RPM"}`,
  ];

  // Vulnerabilities
  if (result.vulnerabilities.length > 0) {
    lines.push("", "### Vulnerabilities");

    // Group by severity
    const critical = result.vulnerabilities.filter((v) => v.severity === "critical");
    const high = result.vulnerabilities.filter((v) => v.severity === "high");
    const medium = result.vulnerabilities.filter((v) => v.severity === "medium");
    const low = result.vulnerabilities.filter((v) => v.severity === "low");

    if (critical.length > 0) {
      lines.push("", "#### Critical");
      for (const vuln of critical) {
        lines.push(...formatVulnerability(vuln));
      }
    }

    if (high.length > 0) {
      lines.push("", "#### High");
      for (const vuln of high) {
        lines.push(...formatVulnerability(vuln));
      }
    }

    if (medium.length > 0) {
      lines.push("", "#### Medium");
      for (const vuln of medium.slice(0, 5)) { // Limit
        lines.push(...formatVulnerability(vuln));
      }
      if (medium.length > 5) {
        lines.push(`- ... and ${medium.length - 5} more medium severity issues`);
      }
    }

    if (low.length > 0) {
      lines.push("", `#### Low (${low.length} issues)`);
      lines.push(`- ${low.map((v) => `${v.package}: ${v.id}`).slice(0, 3).join(", ")}${low.length > 3 ? "..." : ""}`);
    }
  }

  // Outdated dependencies
  if (result.outdatedDeps.length > 0) {
    lines.push("", "### Outdated Dependencies");
    for (const dep of result.outdatedDeps.slice(0, 10)) {
      lines.push(`- **${dep.name}**: ${dep.currentVersion} → ${dep.latestVersion} (${dep.type})`);
    }
    if (result.outdatedDeps.length > 10) {
      lines.push(`- ... and ${result.outdatedDeps.length - 10} more`);
    }
  }

  // Recommendations
  if (result.riskScore > 0) {
    lines.push("", "### Recommendations");
    if (result.vulnerabilities.some((v) => v.severity === "critical" || v.severity === "high")) {
      lines.push("1. **Immediately** address critical and high severity vulnerabilities");
    }
    if (result.outdatedDeps.length > 0) {
      lines.push("2. Update outdated dependencies to their latest versions");
    }
    if (result.vulnerabilities.some((v) => v.fixedVersion)) {
      lines.push("3. Upgrade affected packages to their fixed versions");
    }
  }

  return lines.join("\n");
}

function formatVulnerability(vuln: CVEInfo): string[] {
  const lines = [
    `- **${vuln.id}** in \`${vuln.package}\``,
    `  - ${vuln.summary.slice(0, 150)}${vuln.summary.length > 150 ? "..." : ""}`,
  ];
  if (vuln.fixedVersion) {
    lines.push(`  - Fixed in: ${vuln.fixedVersion}`);
  }
  if (vuln.url) {
    lines.push(`  - ${vuln.url}`);
  }
  return lines;
}

function getRiskEmoji(score: number): string {
  if (score === 0) return "(Low Risk)";
  if (score < 25) return "(Low Risk)";
  if (score < 50) return "(Medium Risk)";
  if (score < 75) return "(High Risk)";
  return "(Critical Risk)";
}

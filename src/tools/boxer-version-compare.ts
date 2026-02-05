import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerVersionCompareSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  version1: z.string().min(1).describe("First version string"),
  operator: z
    .enum(["lt", "le", "eq", "ne", "ge", "gt"])
    .describe("Comparison operator: lt (<), le (<=), eq (=), ne (!=), ge (>=), gt (>)"),
  version2: z.string().min(1).describe("Second version string"),
  format: z
    .enum(["deb", "rpm"])
    .default("deb")
    .describe("Version format (deb for Debian, rpm for RPM)"),
});

type BoxerVersionCompareInput = z.infer<typeof boxerVersionCompareSchema>;

export interface VersionCompareResult {
  version1: string;
  version2: string;
  operator: string;
  result: boolean;
  comparison: "less" | "equal" | "greater";
  explanation: string;
  format: "deb" | "rpm";
}

export async function boxerVersionCompare(input: BoxerVersionCompareInput) {
  try {
    let result: VersionCompareResult;

    if (input.format === "deb") {
      result = await compareDebianVersions(input.name, input.version1, input.operator, input.version2);
    } else {
      result = await compareRpmVersions(input.name, input.version1, input.operator, input.version2);
    }

    return {
      content: [
        {
          type: "text" as const,
          text: formatVersionCompareResult(result),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

async function compareDebianVersions(
  vmName: string,
  version1: string,
  operator: string,
  version2: string
): Promise<VersionCompareResult> {
  // Map our operators to dpkg operators
  const dpkgOperators: Record<string, string> = {
    lt: "lt",
    le: "le",
    eq: "eq",
    ne: "ne",
    ge: "ge",
    gt: "gt",
  };

  const dpkgOp = dpkgOperators[operator];

  // First, get the actual comparison
  const compareResult = await limaShell(
    vmName,
    `dpkg --compare-versions "${version1}" lt "${version2}" && echo "less" || (dpkg --compare-versions "${version1}" eq "${version2}" && echo "equal" || echo "greater")`,
    10_000
  );

  let comparison: "less" | "equal" | "greater";
  const output = compareResult.stdout.trim();
  if (output === "less") {
    comparison = "less";
  } else if (output === "equal") {
    comparison = "equal";
  } else {
    comparison = "greater";
  }

  // Now check the specific comparison requested
  const checkResult = await limaShell(
    vmName,
    `dpkg --compare-versions "${version1}" ${dpkgOp} "${version2}" && echo "true" || echo "false"`,
    10_000
  );

  const result = checkResult.stdout.trim() === "true";

  return {
    version1,
    version2,
    operator,
    result,
    comparison,
    explanation: buildExplanation(version1, comparison, version2, operator, result, "deb"),
    format: "deb",
  };
}

async function compareRpmVersions(
  vmName: string,
  version1: string,
  operator: string,
  version2: string
): Promise<VersionCompareResult> {
  // Check if rpmdev-vercmp is installed
  const checkResult = await limaShell(vmName, "which rpmdev-vercmp", 10_000);
  if (checkResult.exitCode !== 0) {
    // Try to install rpmdevtools
    const installResult = await limaShell(
      vmName,
      "sudo dnf install -y rpmdevtools 2>/dev/null || sudo yum install -y rpmdevtools 2>/dev/null || sudo apt-get install -y rpm",
      60_000
    );
    if (installResult.exitCode !== 0) {
      throw new BoxerError(
        "Failed to install rpmdevtools (provides rpmdev-vercmp)",
        "RPMDEV_INSTALL_FAILED",
        installResult.stderr
      );
    }
  }

  // rpmdev-vercmp returns:
  // 0 if equal
  // 11 if version1 > version2
  // 12 if version1 < version2
  const compareResult = await limaShell(
    vmName,
    `rpmdev-vercmp "${version1}" "${version2}"; echo "exit:$?"`,
    10_000
  );

  const exitMatch = compareResult.stdout.match(/exit:(\d+)/);
  const exitCode = exitMatch ? parseInt(exitMatch[1], 10) : -1;

  let comparison: "less" | "equal" | "greater";
  if (exitCode === 0) {
    comparison = "equal";
  } else if (exitCode === 12) {
    comparison = "less";
  } else if (exitCode === 11) {
    comparison = "greater";
  } else {
    // Fallback: try to parse output
    const output = compareResult.stdout.toLowerCase();
    if (output.includes("<")) {
      comparison = "less";
    } else if (output.includes(">")) {
      comparison = "greater";
    } else {
      comparison = "equal";
    }
  }

  // Determine result based on operator
  let result: boolean;
  switch (operator) {
    case "lt":
      result = comparison === "less";
      break;
    case "le":
      result = comparison === "less" || comparison === "equal";
      break;
    case "eq":
      result = comparison === "equal";
      break;
    case "ne":
      result = comparison !== "equal";
      break;
    case "ge":
      result = comparison === "greater" || comparison === "equal";
      break;
    case "gt":
      result = comparison === "greater";
      break;
    default:
      result = false;
  }

  return {
    version1,
    version2,
    operator,
    result,
    comparison,
    explanation: buildExplanation(version1, comparison, version2, operator, result, "rpm"),
    format: "rpm",
  };
}

function buildExplanation(
  version1: string,
  comparison: "less" | "equal" | "greater",
  version2: string,
  operator: string,
  result: boolean,
  format: "deb" | "rpm"
): string {
  const compSymbols: Record<string, string> = {
    less: "<",
    equal: "=",
    greater: ">",
  };

  const opSymbols: Record<string, string> = {
    lt: "<",
    le: "<=",
    eq: "=",
    ne: "!=",
    ge: ">=",
    gt: ">",
  };

  const actualComparison = `${version1} ${compSymbols[comparison]} ${version2}`;
  const requestedComparison = `${version1} ${opSymbols[operator]} ${version2}`;

  const formatName = format === "deb" ? "Debian" : "RPM";

  return `Using ${formatName} version comparison: ${actualComparison}. Therefore, "${requestedComparison}" is ${result ? "TRUE" : "FALSE"}.`;
}

function formatVersionCompareResult(result: VersionCompareResult): string {
  const opSymbols: Record<string, string> = {
    lt: "<",
    le: "<=",
    eq: "=",
    ne: "!=",
    ge: ">=",
    gt: ">",
  };

  const lines = [
    "## Version Comparison Result",
    "",
    `**Comparison:** \`${result.version1}\` ${opSymbols[result.operator]} \`${result.version2}\``,
    `**Result:** ${result.result ? "**TRUE**" : "**FALSE**"}`,
    `**Format:** ${result.format === "deb" ? "Debian (dpkg)" : "RPM (rpmdev-vercmp)"}`,
    "",
    `**Actual Relationship:** ${result.version1} is ${result.comparison === "equal" ? "equal to" : result.comparison === "less" ? "less than" : "greater than"} ${result.version2}`,
    "",
    result.explanation,
  ];

  // Add version breakdown for Debian
  if (result.format === "deb") {
    const v1Parts = parseDebianVersion(result.version1);
    const v2Parts = parseDebianVersion(result.version2);

    if (v1Parts || v2Parts) {
      lines.push("", "### Version Breakdown");
      if (v1Parts) {
        lines.push(`- \`${result.version1}\`: epoch=${v1Parts.epoch || 0}, upstream=${v1Parts.upstream}, revision=${v1Parts.revision || "0"}`);
      }
      if (v2Parts) {
        lines.push(`- \`${result.version2}\`: epoch=${v2Parts.epoch || 0}, upstream=${v2Parts.upstream}, revision=${v2Parts.revision || "0"}`);
      }
    }
  }

  return lines.join("\n");
}

function parseDebianVersion(version: string): { epoch?: number; upstream: string; revision?: string } | null {
  // Debian version format: [epoch:]upstream_version[-debian_revision]
  const match = version.match(/^(?:(\d+):)?([^-]+)(?:-(.+))?$/);
  if (!match) return null;

  return {
    epoch: match[1] ? parseInt(match[1], 10) : undefined,
    upstream: match[2],
    revision: match[3],
  };
}

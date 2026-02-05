import { z } from "zod";
import { limaShell } from "../lima/commands.js";
import { formatToolError, BoxerError } from "../utils/errors.js";

export const boxerSbomSchema = z.object({
  name: z.string().min(1).describe("Name of the VM"),
  projectDir: z.string().min(1).describe("Path to the package source directory"),
  format: z
    .enum(["spdx", "cyclonedx"])
    .default("spdx")
    .describe("SBOM format to generate"),
  includeDevDeps: z.boolean().default(false).describe("Include development/build dependencies"),
  outputFile: z.string().optional().describe("Path to write SBOM file (optional, returns JSON if not specified)"),
  packageFormat: z
    .enum(["deb", "rpm"])
    .optional()
    .describe("Package format (auto-detected if not specified)"),
  timeout: z.number().default(60_000).describe("Timeout in milliseconds"),
});

type BoxerSbomInput = z.infer<typeof boxerSbomSchema>;

export interface SbomComponent {
  type: "library" | "application" | "framework" | "file";
  name: string;
  version: string;
  purl?: string;
  licenses?: string[];
  supplier?: string;
  description?: string;
}

export interface SbomResult {
  format: "spdx" | "cyclonedx";
  packageName: string;
  packageVersion: string;
  components: SbomComponent[];
  documentNamespace?: string;
  created: string;
  toolName: string;
  toolVersion: string;
  json: string;
}

export async function boxerSbom(input: BoxerSbomInput) {
  try {
    // Detect package format
    let pkgFormat = input.packageFormat;
    if (!pkgFormat) {
      const specCheck = await limaShell(
        input.name,
        `ls "${input.projectDir}"/*.spec 2>/dev/null | head -1`,
        10_000
      );
      pkgFormat = specCheck.stdout.trim() ? "rpm" : "deb";
    }

    const result = await generateSbom(input, pkgFormat);

    // Write to file if specified
    if (input.outputFile) {
      const writeResult = await limaShell(
        input.name,
        `cat > "${input.outputFile}" << 'SBOM_EOF'
${result.json}
SBOM_EOF`,
        10_000
      );
      if (writeResult.exitCode !== 0) {
        throw new BoxerError(
          `Failed to write SBOM to ${input.outputFile}`,
          "SBOM_WRITE_FAILED",
          writeResult.stderr
        );
      }
    }

    return {
      content: [
        {
          type: "text" as const,
          text: formatSbomResult(result, input.outputFile),
        },
      ],
    };
  } catch (error) {
    return formatToolError(error);
  }
}

async function generateSbom(
  input: BoxerSbomInput,
  pkgFormat: "deb" | "rpm"
): Promise<SbomResult> {
  // Get package metadata
  const metadata = pkgFormat === "deb"
    ? await getDebianMetadata(input.name, input.projectDir)
    : await getRpmMetadata(input.name, input.projectDir);

  // Get dependencies
  const components = pkgFormat === "deb"
    ? await getDebianComponents(input.name, input.projectDir, input.includeDevDeps)
    : await getRpmComponents(input.name, input.projectDir, input.includeDevDeps);

  const created = new Date().toISOString();
  const toolName = "boxer-sbom";
  const toolVersion = "0.1.0";

  let json: string;
  if (input.format === "spdx") {
    json = generateSpdxJson(metadata, components, created, toolName, toolVersion);
  } else {
    json = generateCycloneDxJson(metadata, components, created, toolName, toolVersion);
  }

  return {
    format: input.format,
    packageName: metadata.name,
    packageVersion: metadata.version,
    components,
    created,
    toolName,
    toolVersion,
    json,
  };
}

interface PackageMetadata {
  name: string;
  version: string;
  license?: string;
  supplier?: string;
  description?: string;
}

async function getDebianMetadata(
  vmName: string,
  projectDir: string
): Promise<PackageMetadata> {
  const controlResult = await limaShell(
    vmName,
    `cat "${projectDir}/debian/control"`,
    10_000
  );

  const changelogResult = await limaShell(
    vmName,
    `head -1 "${projectDir}/debian/changelog"`,
    10_000
  );

  let name = "unknown";
  let version = "0.0.0";
  let description: string | undefined;
  let supplier: string | undefined;

  if (controlResult.exitCode === 0) {
    const nameMatch = controlResult.stdout.match(/^Source:\s*(.+)$/m);
    if (nameMatch) name = nameMatch[1].trim();

    const descMatch = controlResult.stdout.match(/^Description:\s*(.+)$/m);
    if (descMatch) description = descMatch[1].trim();

    const maintainerMatch = controlResult.stdout.match(/^Maintainer:\s*(.+)$/m);
    if (maintainerMatch) supplier = maintainerMatch[1].trim();
  }

  if (changelogResult.exitCode === 0) {
    const versionMatch = changelogResult.stdout.match(/\(([^)]+)\)/);
    if (versionMatch) version = versionMatch[1];
  }

  // Get license from debian/copyright
  const copyrightResult = await limaShell(
    vmName,
    `grep -m1 "^License:" "${projectDir}/debian/copyright" 2>/dev/null`,
    10_000
  );
  const licenseMatch = copyrightResult.stdout.match(/^License:\s*(.+)$/m);
  const license = licenseMatch?.[1]?.trim();

  return { name, version, license, supplier, description };
}

async function getRpmMetadata(
  vmName: string,
  projectDir: string
): Promise<PackageMetadata> {
  const specResult = await limaShell(
    vmName,
    `cat "${projectDir}"/*.spec 2>/dev/null`,
    10_000
  );

  let name = "unknown";
  let version = "0.0.0";
  let license: string | undefined;
  let description: string | undefined;

  if (specResult.exitCode === 0) {
    const nameMatch = specResult.stdout.match(/^Name:\s*(.+)$/m);
    if (nameMatch) name = nameMatch[1].trim();

    const versionMatch = specResult.stdout.match(/^Version:\s*(.+)$/m);
    if (versionMatch) version = versionMatch[1].trim();

    const licenseMatch = specResult.stdout.match(/^License:\s*(.+)$/m);
    if (licenseMatch) license = licenseMatch[1].trim();

    const summaryMatch = specResult.stdout.match(/^Summary:\s*(.+)$/m);
    if (summaryMatch) description = summaryMatch[1].trim();
  }

  return { name, version, license, description };
}

async function getDebianComponents(
  vmName: string,
  projectDir: string,
  includeDevDeps: boolean
): Promise<SbomComponent[]> {
  const components: SbomComponent[] = [];

  const controlResult = await limaShell(
    vmName,
    `cat "${projectDir}/debian/control"`,
    10_000
  );

  if (controlResult.exitCode !== 0) return components;

  const content = controlResult.stdout;

  // Parse Depends
  const depsMatch = content.match(/^Depends:\s*([^]*?)(?=\n[A-Z]|^$)/m);
  if (depsMatch) {
    const deps = parseDependencies(depsMatch[1]);
    for (const dep of deps) {
      components.push({
        type: "library",
        name: dep.name,
        version: dep.version || "any",
        purl: `pkg:deb/debian/${dep.name}${dep.version ? `@${dep.version}` : ""}`,
      });
    }
  }

  // Parse Build-Depends if includeDevDeps
  if (includeDevDeps) {
    const buildDepsMatch = content.match(/Build-Depends:\s*([^]*?)(?=\n[A-Z]|^$)/m);
    if (buildDepsMatch) {
      const deps = parseDependencies(buildDepsMatch[1]);
      for (const dep of deps) {
        components.push({
          type: "library",
          name: dep.name,
          version: dep.version || "any",
          purl: `pkg:deb/debian/${dep.name}${dep.version ? `@${dep.version}` : ""}`,
          description: "build dependency",
        });
      }
    }
  }

  return components;
}

async function getRpmComponents(
  vmName: string,
  projectDir: string,
  includeDevDeps: boolean
): Promise<SbomComponent[]> {
  const components: SbomComponent[] = [];

  const specResult = await limaShell(
    vmName,
    `cat "${projectDir}"/*.spec 2>/dev/null`,
    10_000
  );

  if (specResult.exitCode !== 0) return components;

  const content = specResult.stdout;

  // Parse Requires
  const requiresMatches = content.matchAll(/^Requires:\s*(.+)$/gm);
  for (const match of requiresMatches) {
    const deps = parseRpmDependencies(match[1]);
    for (const dep of deps) {
      components.push({
        type: "library",
        name: dep.name,
        version: dep.version || "any",
        purl: `pkg:rpm/fedora/${dep.name}${dep.version ? `@${dep.version}` : ""}`,
      });
    }
  }

  // Parse BuildRequires if includeDevDeps
  if (includeDevDeps) {
    const buildRequiresMatches = content.matchAll(/^BuildRequires:\s*(.+)$/gm);
    for (const match of buildRequiresMatches) {
      const deps = parseRpmDependencies(match[1]);
      for (const dep of deps) {
        components.push({
          type: "library",
          name: dep.name,
          version: dep.version || "any",
          purl: `pkg:rpm/fedora/${dep.name}${dep.version ? `@${dep.version}` : ""}`,
          description: "build dependency",
        });
      }
    }
  }

  return components;
}

function parseDependencies(depString: string): Array<{ name: string; version?: string }> {
  const deps: Array<{ name: string; version?: string }> = [];
  const entries = depString.split(",");

  for (const entry of entries) {
    const clean = entry.trim().replace(/\n/g, " ").split("|")[0].trim();
    if (!clean) continue;

    const match = clean.match(/^([a-z0-9][\w.+-]*)\s*(?:\((?:[<>=!]+)\s*([^)]+)\))?/i);
    if (match) {
      deps.push({
        name: match[1],
        version: match[2]?.trim(),
      });
    }
  }

  return deps;
}

function parseRpmDependencies(depString: string): Array<{ name: string; version?: string }> {
  const deps: Array<{ name: string; version?: string }> = [];
  const parts = depString.split(/\s+/);

  let i = 0;
  while (i < parts.length) {
    const name = parts[i];
    if (!name || name.startsWith("%")) {
      i++;
      continue;
    }

    let version: string | undefined;
    if (i + 2 < parts.length && [">=", "<=", "=", ">", "<"].includes(parts[i + 1])) {
      version = parts[i + 2];
      i += 3;
    } else {
      i++;
    }

    deps.push({ name, version });
  }

  return deps;
}

function generateSpdxJson(
  metadata: PackageMetadata,
  components: SbomComponent[],
  created: string,
  toolName: string,
  toolVersion: string
): string {
  const spdx = {
    spdxVersion: "SPDX-2.3",
    dataLicense: "CC0-1.0",
    SPDXID: "SPDXRef-DOCUMENT",
    name: `${metadata.name}-sbom`,
    documentNamespace: `https://spdx.org/spdxdocs/${metadata.name}-${metadata.version}-${Date.now()}`,
    creationInfo: {
      created,
      creators: [`Tool: ${toolName}-${toolVersion}`],
    },
    packages: [
      {
        SPDXID: "SPDXRef-Package",
        name: metadata.name,
        versionInfo: metadata.version,
        downloadLocation: "NOASSERTION",
        filesAnalyzed: false,
        licenseConcluded: metadata.license || "NOASSERTION",
        licenseDeclared: metadata.license || "NOASSERTION",
        copyrightText: "NOASSERTION",
        supplier: metadata.supplier ? `Organization: ${metadata.supplier}` : "NOASSERTION",
        description: metadata.description,
      },
      ...components.map((c, i) => ({
        SPDXID: `SPDXRef-Package-${i + 1}`,
        name: c.name,
        versionInfo: c.version,
        downloadLocation: "NOASSERTION",
        filesAnalyzed: false,
        licenseConcluded: c.licenses?.[0] || "NOASSERTION",
        licenseDeclared: c.licenses?.[0] || "NOASSERTION",
        copyrightText: "NOASSERTION",
        externalRefs: c.purl
          ? [
              {
                referenceCategory: "PACKAGE-MANAGER",
                referenceType: "purl",
                referenceLocator: c.purl,
              },
            ]
          : undefined,
      })),
    ],
    relationships: [
      {
        spdxElementId: "SPDXRef-DOCUMENT",
        relatedSpdxElement: "SPDXRef-Package",
        relationshipType: "DESCRIBES",
      },
      ...components.map((_, i) => ({
        spdxElementId: "SPDXRef-Package",
        relatedSpdxElement: `SPDXRef-Package-${i + 1}`,
        relationshipType: "DEPENDS_ON",
      })),
    ],
  };

  return JSON.stringify(spdx, null, 2);
}

function generateCycloneDxJson(
  metadata: PackageMetadata,
  components: SbomComponent[],
  created: string,
  toolName: string,
  toolVersion: string
): string {
  const cdx = {
    bomFormat: "CycloneDX",
    specVersion: "1.5",
    serialNumber: `urn:uuid:${generateUUID()}`,
    version: 1,
    metadata: {
      timestamp: created,
      tools: [
        {
          vendor: "boxer",
          name: toolName,
          version: toolVersion,
        },
      ],
      component: {
        type: "application",
        name: metadata.name,
        version: metadata.version,
        description: metadata.description,
        licenses: metadata.license
          ? [{ license: { id: metadata.license } }]
          : undefined,
        supplier: metadata.supplier
          ? { name: metadata.supplier }
          : undefined,
      },
    },
    components: components.map((c) => ({
      type: c.type,
      name: c.name,
      version: c.version,
      purl: c.purl,
      licenses: c.licenses?.map((l) => ({ license: { id: l } })),
      description: c.description,
    })),
    dependencies: [
      {
        ref: `${metadata.name}@${metadata.version}`,
        dependsOn: components.map((c) => c.purl || `${c.name}@${c.version}`),
      },
    ],
  };

  return JSON.stringify(cdx, null, 2);
}

function generateUUID(): string {
  // Simple UUID v4 generation
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatSbomResult(result: SbomResult, outputFile?: string): string {
  const lines = [
    "## SBOM Generation Results",
    "",
    `**Format:** ${result.format === "spdx" ? "SPDX 2.3" : "CycloneDX 1.5"}`,
    `**Package:** ${result.packageName} v${result.packageVersion}`,
    `**Components:** ${result.components.length}`,
    `**Generated:** ${result.created}`,
  ];

  if (outputFile) {
    lines.push(`**Output File:** ${outputFile}`);
  }

  // Component summary
  lines.push("", "### Components");

  const byType = new Map<string, SbomComponent[]>();
  for (const comp of result.components) {
    const type = comp.description?.includes("build") ? "Build Dependencies" : "Runtime Dependencies";
    const existing = byType.get(type) || [];
    existing.push(comp);
    byType.set(type, existing);
  }

  for (const [type, comps] of byType) {
    lines.push("", `#### ${type} (${comps.length})`);
    for (const comp of comps.slice(0, 15)) {
      lines.push(`- ${comp.name}@${comp.version}`);
    }
    if (comps.length > 15) {
      lines.push(`- ... and ${comps.length - 15} more`);
    }
  }

  // Show JSON preview if not written to file
  if (!outputFile) {
    const preview = result.json.slice(0, 500);
    lines.push(
      "",
      "### JSON Preview",
      "```json",
      preview + (result.json.length > 500 ? "\n..." : ""),
      "```"
    );
  }

  return lines.join("\n");
}

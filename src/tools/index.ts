import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { boxerCreateSchema, boxerCreate } from "./boxer-create.js";
import { boxerStartSchema, boxerStart } from "./boxer-start.js";
import { boxerStopSchema, boxerStop } from "./boxer-stop.js";
import { boxerDestroySchema, boxerDestroy } from "./boxer-destroy.js";
import { boxerStatusSchema, boxerStatus } from "./boxer-status.js";
import { boxerInstallPackageSchema, boxerInstallPackage } from "./boxer-install-package.js";
import { boxerRunCommandSchema, boxerRunCommand } from "./boxer-run-command.js";
import { boxerRunTestsSchema, boxerRunTests } from "./boxer-run-tests.js";
import { boxerLogsSchema, boxerLogs } from "./boxer-logs.js";
import { boxerWatchSchema, boxerWatch } from "./boxer-watch.js";
import { boxerConfigureSchema, boxerConfigure } from "./boxer-configure.js";
import { boxerListImagesSchema, boxerListImages } from "./boxer-list-images.js";
import { boxerDetectSchema, boxerDetect } from "./boxer-detect.js";
import { boxerTestSetupSchema, boxerTestSetup } from "./boxer-test-setup.js";
import { boxerTestSchema, boxerTest } from "./boxer-test.js";
import { boxerTestInitSchema, boxerTestInit } from "./boxer-test-init.js";
import { boxerLintSchema, boxerLint } from "./boxer-lint.js";
import { boxerAutopkgtestSchema, boxerAutopkgtest } from "./boxer-autopkgtest.js";
import { boxerChangelogSchema, boxerChangelog } from "./boxer-changelog.js";
import { boxerPiupartsSchema, boxerPiuparts } from "./boxer-piuparts.js";
import { boxerCheckpointSchema, boxerCheckpoint } from "./boxer-checkpoint.js";
import { boxerMatrixSchema, boxerMatrix } from "./boxer-matrix.js";
import { boxerRepoSchema, boxerRepo } from "./boxer-repo.js";
import { boxerRpmlintSchema, boxerRpmlint } from "./boxer-rpmlint.js";
import { boxerRpmChangelogSchema, boxerRpmChangelog } from "./boxer-rpm-changelog.js";
import { boxerInitPackageSchema, boxerInitPackage } from "./boxer-init-package.js";
import { boxerPkgLintSchema, boxerPkgLint } from "./boxer-pkg-lint.js";
// New tools from feature audit
import { boxerUscanSchema, boxerUscan } from "./boxer-uscan.js";
import { boxerWrapAndSortSchema, boxerWrapAndSort } from "./boxer-wrap-and-sort.js";
import { boxerBlhcSchema, boxerBlhc } from "./boxer-blhc.js";
import { boxerVersionCompareSchema, boxerVersionCompare } from "./boxer-version-compare.js";
import { boxerLicenseCheckSchema, boxerLicenseCheck } from "./boxer-license-check.js";
import { boxerAuditSchema, boxerAudit } from "./boxer-audit.js";
import { boxerSbomSchema, boxerSbom } from "./boxer-sbom.js";

export function registerTools(server: McpServer): void {
  server.tool(
    "boxer_create",
    "Create a new Lima VM for testing .deb or .rpm packages. Supports Debian, Ubuntu, Fedora, CentOS Stream, Rocky, AlmaLinux, and Amazon Linux.",
    boxerCreateSchema.shape,
    async (input) => boxerCreate(boxerCreateSchema.parse(input))
  );

  server.tool(
    "boxer_start",
    "Start a Lima VM, create a tmux session for console access, and begin streaming journal logs.",
    boxerStartSchema.shape,
    async (input) => boxerStart(boxerStartSchema.parse(input))
  );

  server.tool(
    "boxer_stop",
    "Stop a running VM, kill its tmux session, and stop the log streamer and file watcher.",
    boxerStopSchema.shape,
    async (input) => boxerStop(boxerStopSchema.parse(input))
  );

  server.tool(
    "boxer_destroy",
    "Permanently delete a Lima VM and clean up all associated resources.",
    boxerDestroySchema.shape,
    async (input) => boxerDestroy(boxerDestroySchema.parse(input))
  );

  server.tool(
    "boxer_status",
    "Get the status of one or all Lima VMs, including tmux sessions, log streamers, and file watchers.",
    boxerStatusSchema.shape,
    async (input) => boxerStatus(boxerStatusSchema.parse(input))
  );

  server.tool(
    "boxer_install_package",
    "Copy a .deb or .rpm package from the host into the VM and install it. Supports listing package files and finding specific binary packages.",
    boxerInstallPackageSchema.shape,
    async (input) => boxerInstallPackage(boxerInstallPackageSchema.parse(input))
  );

  server.tool(
    "boxer_run_command",
    "Execute a shell command inside the VM and return stdout, stderr, and exit code.",
    boxerRunCommandSchema.shape,
    async (input) => boxerRunCommand(boxerRunCommandSchema.parse(input))
  );

  server.tool(
    "boxer_run_tests",
    "Run a test command inside the VM with a longer timeout. Returns structured results with a summary of the last 20 lines.",
    boxerRunTestsSchema.shape,
    async (input) => boxerRunTests(boxerRunTestsSchema.parse(input))
  );

  server.tool(
    "boxer_logs",
    "Retrieve logs from the VM. Supports journal (systemd), dpkg, apt-history, and apt-term log sources. Uses in-memory buffer when available for journal logs.",
    boxerLogsSchema.shape,
    async (input) => boxerLogs(boxerLogsSchema.parse(input))
  );

  server.tool(
    "boxer_watch",
    "Watch for changes and sync to VM. Legacy mode: watch a directory for package files. Smart mode: provide projectDir to auto-detect project type (deb or rpm), build in VM, install, and take appropriate post-action.",
    boxerWatchSchema.shape,
    async (input) => boxerWatch(boxerWatchSchema.parse(input))
  );

  server.tool(
    "boxer_configure",
    "Update VM configuration. Package changes apply live (hot), while distro/resource changes trigger a full rebuild (cold). Use dryRun to preview changes.",
    boxerConfigureSchema.shape,
    async (input) => boxerConfigure(boxerConfigureSchema.parse(input))
  );

  server.tool(
    "boxer_detect",
    "Analyze a project directory to detect its type (deb or rpm), parse package metadata, find systemd service files, analyze build system, and report build configuration.",
    boxerDetectSchema.shape,
    async (input) => boxerDetect(boxerDetectSchema.parse(input))
  );

  server.tool(
    "boxer_list_images",
    "List available built-in cloud images for VM creation. Supports Debian, Ubuntu, Fedora, CentOS Stream, Rocky, AlmaLinux, and Amazon Linux.",
    boxerListImagesSchema.shape,
    async (input) => boxerListImages(boxerListImagesSchema.parse(input))
  );

  server.tool(
    "boxer_test_setup",
    "Install test frameworks (testinfra, beakerlib, molecule) inside a VM. Idempotent — skips already-installed frameworks unless force is true.",
    boxerTestSetupSchema.shape,
    async (input) => boxerTestSetup(boxerTestSetupSchema.parse(input))
  );

  server.tool(
    "boxer_test",
    "Run tests inside the VM using a specified framework. Returns structured pass/fail results. Supports testinfra (Python), beakerlib (Bash), and molecule (Ansible+testinfra).",
    boxerTestSchema.shape,
    async (input) => boxerTest(boxerTestSchema.parse(input))
  );

  server.tool(
    "boxer_test_init",
    "Generate Molecule scaffold (delegated driver targeting localhost) in a project directory. Creates molecule.yml, converge/verify playbooks, and sample testinfra tests.",
    boxerTestInitSchema.shape,
    async (input) => boxerTestInit(boxerTestInitSchema.parse(input))
  );

  // Debian-specific tools
  server.tool(
    "boxer_lint",
    "Run lintian on a .deb or .changes file inside the VM. Returns structured results grouped by severity (error, warning, info, pedantic) with descriptions.",
    boxerLintSchema.shape,
    async (input) => boxerLint(boxerLintSchema.parse(input))
  );

  server.tool(
    "boxer_autopkgtest",
    "Run DEP-8 autopkgtest on a .changes or .dsc file inside the VM. Returns structured test results with pass/fail status for each test case.",
    boxerAutopkgtestSchema.shape,
    async (input) => boxerAutopkgtest(boxerAutopkgtestSchema.parse(input))
  );

  server.tool(
    "boxer_changelog",
    "Manage debian/changelog via dch. Actions: new-version (increment/set version), append (add entry), nmu (non-maintainer upload), backport (~bpo), finalize (release).",
    boxerChangelogSchema.shape,
    async (input) => boxerChangelog(boxerChangelogSchema.parse(input))
  );

  server.tool(
    "boxer_piuparts",
    "Test the install/upgrade/purge lifecycle of a .deb package using piuparts. Returns phase-by-phase results.",
    boxerPiupartsSchema.shape,
    async (input) => boxerPiuparts(boxerPiupartsSchema.parse(input))
  );

  server.tool(
    "boxer_checkpoint",
    "Create, restore, list, or delete package state checkpoints. Captures dpkg selections and apt sources for later restoration.",
    boxerCheckpointSchema.shape,
    async (input) => boxerCheckpoint(boxerCheckpointSchema.parse(input))
  );

  server.tool(
    "boxer_matrix",
    "Run tests across multiple distro/version targets in parallel. Creates temporary VMs, optionally copies package and runs setup, then executes test command in each.",
    boxerMatrixSchema.shape,
    async (input) => boxerMatrix(boxerMatrixSchema.parse(input))
  );

  server.tool(
    "boxer_repo",
    "Manage package repositories inside the VM. Actions: add-ppa (Debian/Ubuntu), add-copr (Fedora), add-source, add-key, enable-repo, disable-repo, list, remove.",
    boxerRepoSchema.shape,
    async (input) => boxerRepo(boxerRepoSchema.parse(input))
  );

  // RPM-specific tools
  server.tool(
    "boxer_rpmlint",
    "Run rpmlint on a .rpm or .spec file inside the VM. Returns structured results with errors and warnings.",
    boxerRpmlintSchema.shape,
    async (input) => boxerRpmlint(boxerRpmlintSchema.parse(input))
  );

  server.tool(
    "boxer_rpm_changelog",
    "Manage RPM spec file changelog via rpmdev-bumpspec. Actions: bump (increment version/release), append (add entry to current version).",
    boxerRpmChangelogSchema.shape,
    async (input) => boxerRpmChangelog(boxerRpmChangelogSchema.parse(input))
  );

  // Cross-platform tools
  server.tool(
    "boxer_init_package",
    "Scaffold a new package from template. Supports both deb (debian/ directory) and rpm (spec file) formats. Types: cli, daemon, library, python.",
    boxerInitPackageSchema.shape,
    async (input) => boxerInitPackage(boxerInitPackageSchema.parse(input))
  );

  server.tool(
    "boxer_pkg_lint",
    "Unified package linting tool. Automatically delegates to lintian (deb) or rpmlint (rpm) based on file extension or VM distro.",
    boxerPkgLintSchema.shape,
    async (input) => boxerPkgLint(boxerPkgLintSchema.parse(input))
  );

  // Upstream version tracking
  server.tool(
    "boxer_uscan",
    "Check for new upstream releases using debian/watch file. Can report available versions or download new tarballs.",
    boxerUscanSchema.shape,
    async (input) => boxerUscan(boxerUscanSchema.parse(input))
  );

  // Code formatting
  server.tool(
    "boxer_wrap_and_sort",
    "Format debian/control, debian/copyright, and debian/tests/control. Sorts dependencies alphabetically and wraps long lines consistently.",
    boxerWrapAndSortSchema.shape,
    async (input) => boxerWrapAndSort(boxerWrapAndSortSchema.parse(input))
  );

  // Build hardening check
  server.tool(
    "boxer_blhc",
    "Check build logs for missing hardening flags (PIE, RELRO, stack protector, fortify source). Returns structured results with recommendations.",
    boxerBlhcSchema.shape,
    async (input) => boxerBlhc(boxerBlhcSchema.parse(input))
  );

  // Version comparison
  server.tool(
    "boxer_version_compare",
    "Compare package versions using dpkg (deb) or rpmdev-vercmp (rpm). Supports all comparison operators: lt, le, eq, ne, ge, gt.",
    boxerVersionCompareSchema.shape,
    async (input) => boxerVersionCompare(boxerVersionCompareSchema.parse(input))
  );

  // License validation
  server.tool(
    "boxer_license_check",
    "Validate package licenses against SPDX identifiers. Parses debian/copyright or spec License field, scans source files, and suggests SPDX expressions.",
    boxerLicenseCheckSchema.shape,
    async (input) => boxerLicenseCheck(boxerLicenseCheckSchema.parse(input))
  );

  // Security audit
  server.tool(
    "boxer_audit",
    "Audit package dependencies for known vulnerabilities (CVEs) and outdated packages. Queries OSV.dev database and package managers.",
    boxerAuditSchema.shape,
    async (input) => boxerAudit(boxerAuditSchema.parse(input))
  );

  // SBOM generation
  server.tool(
    "boxer_sbom",
    "Generate Software Bill of Materials (SBOM) in SPDX or CycloneDX format. Includes all dependencies with versions and licenses.",
    boxerSbomSchema.shape,
    async (input) => boxerSbom(boxerSbomSchema.parse(input))
  );
}

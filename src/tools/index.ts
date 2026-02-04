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

export function registerTools(server: McpServer): void {
  server.tool(
    "boxer_create",
    "Create a new Lima VM for testing .deb packages. Generates a Lima YAML config and provisions the VM with the specified distro and packages.",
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
    "Copy a .deb package from the host into the VM and install it with dpkg. Supports listing .deb files and finding specific binary packages.",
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
    "Watch for changes and sync to VM. Legacy mode: watch a directory for .deb files. Smart mode: provide projectDir to auto-detect project type, build in VM, install, and take appropriate post-action (restart service, daemon-reload, fix deps).",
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
    "Analyze a project directory to detect its type, parse debian/control for package metadata, find systemd service files, analyze build system, detect git-buildpackage and quilt format, and report build configuration.",
    boxerDetectSchema.shape,
    async (input) => boxerDetect(boxerDetectSchema.parse(input))
  );

  server.tool(
    "boxer_list_images",
    "List available built-in cloud images for VM creation. Optionally filter by distro.",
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

  // New Tier 1 tools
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

  // New Tier 2 tools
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
    "Run tests across multiple distro/version targets in parallel. Creates temporary VMs, optionally copies .deb and runs setup, then executes test command in each.",
    boxerMatrixSchema.shape,
    async (input) => boxerMatrix(boxerMatrixSchema.parse(input))
  );

  server.tool(
    "boxer_repo",
    "Manage apt sources, PPAs, and GPG keys inside the VM. Actions: add-ppa, add-source, add-key, list, remove.",
    boxerRepoSchema.shape,
    async (input) => boxerRepo(boxerRepoSchema.parse(input))
  );
}

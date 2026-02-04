export const BOXER_WORKFLOW_GUIDE = `# Boxer Workflow Guide

## Tool Inventory

| Tool | Description |
|------|-------------|
| boxer_create | Create a new Lima VM for package testing |
| boxer_start | Start VM, tmux session, and log streamer |
| boxer_stop | Stop VM and clean up resources |
| boxer_destroy | Permanently delete VM |
| boxer_status | Show status of one or all VMs |
| boxer_detect | Analyze project to detect type and metadata |
| boxer_watch | Watch project directory for changes, auto-build/install |
| boxer_configure | Update VM configuration (hot/cold changes) |
| boxer_run_command | Execute shell command in VM |
| boxer_run_tests | Run test command with extended timeout |
| boxer_install_package | Copy and install .deb in VM |
| boxer_logs | View journal, dpkg, or apt logs |
| boxer_list_images | List available cloud images |
| boxer_test_setup | Install test frameworks in VM |
| boxer_test | Run tests (testinfra/beakerlib/molecule) |
| boxer_test_init | Generate Molecule scaffold |
| boxer_lint | Run lintian on .deb/.changes |
| boxer_autopkgtest | Run DEP-8 autopkgtest |
| boxer_changelog | Manage debian/changelog via dch |
| boxer_piuparts | Test install/upgrade/purge lifecycle |
| boxer_checkpoint | Save/restore package state snapshots |
| boxer_matrix | Run tests across multiple distros |
| boxer_repo | Manage apt sources and GPG keys |

## Workflow: New Package Development

1. **Detect project**: \`boxer_detect\` → understand package structure
2. **Create VM**: \`boxer_create\` with build tools
3. **Start VM**: \`boxer_start\` → boots VM, starts logging
4. **Watch mode**: \`boxer_watch\` with projectDir → auto-build on changes
5. **Iterate**: Edit source → auto-rebuild → auto-install → auto-restart
6. **Test**: \`boxer_test_setup\` + \`boxer_test\` for infrastructure tests
7. **Lint**: \`boxer_lint\` on built .changes file
8. **QA**: \`boxer_autopkgtest\` for DEP-8 tests

## Workflow: New Upstream Version

1. **Detect**: \`boxer_detect\` → get current version info
2. **Download**: \`boxer_run_command\` → uscan --download-current-version
3. **Changelog**: \`boxer_changelog\` action=new-version → bump version
4. **Quilt refresh**: \`boxer_run_command\` → quilt push -a && quilt refresh
5. **Build**: \`boxer_run_command\` → dpkg-buildpackage
6. **Lint**: \`boxer_lint\` → check for new issues
7. **Test**: \`boxer_autopkgtest\` → verify tests pass

## Workflow: Backport

1. **Create target VM**: \`boxer_create\` with target distro/version
2. **Detect**: \`boxer_detect\` → get package info
3. **Changelog**: \`boxer_changelog\` action=backport → ~bpoNN+1
4. **Check deps**: \`boxer_run_command\` → dpkg-checkbuilddeps
5. **Build**: \`boxer_run_command\` → dpkg-buildpackage
6. **Test**: \`boxer_autopkgtest\` and \`boxer_test\`
7. **Lint**: \`boxer_lint\`

## Workflow: NMU (Non-Maintainer Upload)

1. **Clone source**: \`boxer_run_command\` → apt-get source package
2. **Changelog**: \`boxer_changelog\` action=nmu
3. **Apply fix**: Edit source
4. **Build**: \`boxer_run_command\` → dpkg-buildpackage
5. **Test**: \`boxer_autopkgtest\`
6. **Lint**: \`boxer_lint\`

## Workflow: QA Pipeline

1. **Lint**: \`boxer_lint\` on .changes → check for E:/W: tags
2. **DEP-8 tests**: \`boxer_autopkgtest\` → run test suite
3. **Install lifecycle**: \`boxer_piuparts\` → install/purge test
4. **Multi-distro**: \`boxer_matrix\` → test across distros
5. **Review**: Summarize all results

## Smart Sync Details

### Tier Classification
- **Skip (0)**: .git, README, LICENSE, tests, markdown
- **BuildInstall (1)**: debian/* files, source code (no service)
- **BuildInstallRestart (2)**: Source code when service detected
- **BuildInstallDaemonReload (3)**: .service files
- **BuildInstallFixDeps (4)**: debian/control

### Action Priority
When multiple files change simultaneously, the highest-priority action wins.
Changes during an active build are queued and processed after completion.

## Available Distros

| Distro | Version | Codename |
|--------|---------|----------|
| Debian | 12 | bookworm |
| Debian | 13 | trixie |
| Ubuntu | 22.04 | jammy |
| Ubuntu | 24.04 | noble |
`;

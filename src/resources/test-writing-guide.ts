export const TEST_WRITING_GUIDE = `# Test Writing Guide for Debian Packages

## Testinfra (Python)

### Setup
\`\`\`
boxer_test_setup(name="vm", framework="testinfra")
\`\`\`

### Full Example
\`\`\`python
# tests/test_mypackage.py
import pytest

def test_package_installed(host):
    pkg = host.package("mypackage")
    assert pkg.is_installed
    assert pkg.version.startswith("1.")

def test_service_running(host):
    svc = host.service("mypackage")
    assert svc.is_running
    assert svc.is_enabled

def test_config_file(host):
    cfg = host.file("/etc/mypackage/config.conf")
    assert cfg.exists
    assert cfg.user == "root"
    assert cfg.group == "root"
    assert cfg.mode == 0o644
    assert cfg.contains("key=value")

def test_port_listening(host):
    assert host.socket("tcp://0.0.0.0:8080").is_listening

def test_process_running(host):
    proc = host.process.filter(comm="mypackaged")
    assert len(proc) >= 1

def test_command_works(host):
    cmd = host.run("mypackage --version")
    assert cmd.rc == 0
    assert "1." in cmd.stdout

def test_user_exists(host):
    user = host.user("mypackage")
    assert user.exists
    assert user.shell == "/usr/sbin/nologin"
    assert "mypackage" in user.groups

def test_systemd_unit(host):
    unit = host.systemd("mypackage.service")
    assert unit["ActiveState"] == "active"
    assert unit["SubState"] == "running"
\`\`\`

### Module Reference
| Module | Methods |
|--------|---------|
| host.package(name) | is_installed, version |
| host.service(name) | is_running, is_enabled, is_valid |
| host.file(path) | exists, is_file, is_directory, user, group, mode, contains, content, md5sum |
| host.socket(spec) | is_listening |
| host.process.filter() | Returns process list |
| host.run(cmd) | rc, stdout, stderr |
| host.user(name) | exists, uid, gid, group, groups, shell, home |
| host.group(name) | exists, gid |
| host.systemd(unit) | Dict of unit properties |
| host.pip(pkg) | is_installed, version |
| host.mount(path) | exists, type, device, options |

## BeakerLib (Bash)

### Setup
\`\`\`
boxer_test_setup(name="vm", framework="beakerlib")
\`\`\`

### Full Example
\`\`\`bash
#!/bin/bash
. /usr/share/beakerlib/beakerlib.sh

rlJournalStart
    rlPhaseStartSetup "Install package"
        rlRun "dpkg -i /tmp/mypackage_1.0_amd64.deb" 0 "Install package"
        rlRun "apt-get install -f -y" 0 "Fix dependencies"
    rlPhaseEnd

    rlPhaseStartTest "Verify installation"
        rlRun "dpkg -s mypackage" 0 "Package is installed"
        rlAssertExists "/usr/bin/mypackage"
        rlAssertExists "/etc/mypackage/config.conf"
    rlPhaseEnd

    rlPhaseStartTest "Service management"
        rlRun "systemctl start mypackage" 0 "Start service"
        rlRun "systemctl is-active mypackage" 0 "Service is active"
        rlServiceStart mypackage
        rlRun "systemctl is-enabled mypackage" 0 "Service is enabled"
    rlPhaseEnd

    rlPhaseStartTest "Functionality"
        rlRun "mypackage --version" 0 "Version check"
        rlRun "curl -sf http://localhost:8080/health" 0 "Health endpoint"
    rlPhaseEnd

    rlPhaseStartCleanup "Cleanup"
        rlServiceRestore mypackage
        rlRun "apt-get purge -y mypackage" 0 "Purge package"
    rlPhaseEnd
rlJournalEnd
rlJournalPrintText
\`\`\`

### Function Reference
| Function | Description |
|----------|-------------|
| rlRun "cmd" exit "msg" | Run command and check exit code |
| rlAssertExists path | Assert file exists |
| rlAssertNotExists path | Assert file doesn't exist |
| rlAssertGrep pattern file | Assert pattern in file |
| rlAssertNotGrep pattern file | Assert pattern not in file |
| rlAssertEquals msg val1 val2 | Assert values equal |
| rlServiceStart name | Start and remember service state |
| rlServiceStop name | Stop service |
| rlServiceRestore name | Restore service to original state |
| rlFileBackup path | Backup file for restoration |
| rlFileRestore | Restore all backed up files |
| rlLog "msg" | Log info message |
| rlLogWarning "msg" | Log warning |

## Autopkgtest / DEP-8

### debian/tests/control
\`\`\`
Tests: test-basic
Depends: mypackage, curl
Restrictions: needs-root

Tests: test-integration
Depends: mypackage, mypackage-doc
Restrictions: needs-root, isolation-container
\`\`\`

### Test Scripts
\`\`\`bash
#!/bin/sh
# debian/tests/test-basic
set -e
mypackage --version
dpkg -s mypackage | grep -q "Status: install ok installed"
echo "PASS basic tests"
\`\`\`

### Running in Boxer
\`\`\`
boxer_autopkgtest(name="vm", targetFile="/path/to/package.changes")
\`\`\`

## Molecule (Ansible + Testinfra)

### Setup
\`\`\`
boxer_test_init(projectDir="/path", scenario="default")
boxer_test_setup(name="vm", framework="molecule")
\`\`\`

### Project Structure
\`\`\`
molecule/
  default/
    molecule.yml       # Molecule config (delegated driver)
    converge.yml       # Install/configure playbook
    verify.yml         # Optional verify playbook
    create.yml         # No-op (boxer manages VM)
    destroy.yml        # No-op
    tests/
      test_default.py  # Testinfra tests
\`\`\`

### Running in Boxer
\`\`\`
boxer_test(name="vm", framework="molecule", testPath="/project/molecule/default")
\`\`\`
`;

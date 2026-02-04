export function generateMoleculeYml(scenarioName: string): string {
  return `---
dependency:
  name: galaxy
driver:
  name: delegated
  options:
    managed: false
platforms:
  - name: localhost
    groups:
      - all
provisioner:
  name: ansible
  inventory:
    host_vars:
      localhost:
        ansible_connection: local
        ansible_python_interpreter: /usr/bin/python3
verifier:
  name: testinfra
  options:
    v: true
    hosts: localhost
  env:
    PATH: "/opt/boxer-venv/bin:$PATH"
scenario:
  name: ${scenarioName}
`;
}

export function generateConvergeYml(packageName?: string): string {
  const debTask = packageName
    ? `    - name: Install ${packageName}
      ansible.builtin.apt:
        deb: "{{ deb_path | default('../../../' + '*.deb') }}"
      become: true

    - name: Fix broken dependencies
      ansible.builtin.apt:
        state: fixed
      become: true`
    : `    - name: Install package
      ansible.builtin.apt:
        deb: "{{ deb_path }}"
      become: true

    - name: Fix broken dependencies
      ansible.builtin.apt:
        state: fixed
      become: true`;

  return `---
- name: Converge
  hosts: localhost
  connection: local
  gather_facts: true
  tasks:
${debTask}
`;
}

export function generateDelegatedCreateYml(): string {
  return `---
- name: Create
  hosts: localhost
  connection: local
  gather_facts: false
  tasks:
    - name: VM lifecycle managed by boxer
      ansible.builtin.debug:
        msg: "Create is a no-op — boxer manages the VM lifecycle."
`;
}

export function generateDelegatedDestroyYml(): string {
  return `---
- name: Destroy
  hosts: localhost
  connection: local
  gather_facts: false
  tasks:
    - name: VM lifecycle managed by boxer
      ansible.builtin.debug:
        msg: "Destroy is a no-op — boxer manages the VM lifecycle."
`;
}

export function generateSampleTest(packageName?: string): string {
  const pkg = packageName ?? "PACKAGE_NAME";
  return `"""Sample testinfra tests for ${pkg}."""


def test_package_installed(host):
    """Verify the package is installed."""
    pkg = host.package("${pkg}")
    assert pkg.is_installed


def test_service_running(host):
    """Verify the service is running."""
    svc = host.service("${pkg}")
    assert svc.is_running


def test_service_enabled(host):
    """Verify the service is enabled at boot."""
    svc = host.service("${pkg}")
    assert svc.is_enabled
`;
}

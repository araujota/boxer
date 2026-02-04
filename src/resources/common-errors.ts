export const COMMON_ERRORS = `# Common Errors and Solutions

## Boxer Errors

| Error Code | Cause | Solution |
|------------|-------|----------|
| LIMA_CREATE_FAILED | VM creation failed | Check \`limactl\` is installed, sufficient disk space, valid image URL |
| LIMA_START_FAILED | VM won't start | Check \`limactl list\`, may need \`limactl delete\` and recreate |
| BUILD_DEPS_FAILED | Build dependency install failed | Run \`boxer_run_command\` with \`apt-get update\` then retry |
| FRAMEWORK_NOT_INSTALLED | Test framework missing | Use \`boxer_test_setup\` to install |
| NOT_DEBIAN_PROJECT | No debian/control found | Ensure projectDir points to root of Debian source package |
| UNSUPPORTED_PROJECT | Unknown project type | Only Debian packages are currently supported |
| INVALID_DISTRO | Unknown distro/version | Use \`boxer_list_images\` to see available options |
| LINTIAN_NOT_INSTALLED | Lintian not in VM | Set autoInstall=true or run \`boxer_run_command\` to install |
| LINTIAN_INSTALL_FAILED | Lintian install failed | Check VM network, run apt-get update |
| AUTOPKGTEST_NOT_INSTALLED | autopkgtest not in VM | Set autoInstall=true |
| AUTOPKGTEST_TESTBED_ERROR | Test environment broken | Check VM state, may need restart |
| DCH_NOT_INSTALLED | devscripts not in VM | Set autoInstall=true |
| DCH_MESSAGE_REQUIRED | Missing changelog message | Provide message parameter |
| PIUPARTS_INSTALL_FAILED | piuparts install failed | Check VM network |
| CHECKPOINT_NOT_FOUND | Invalid checkpoint ID | Use boxer_checkpoint list to see available IDs |
| BINARY_PKG_NOT_FOUND | No matching .deb file | Check debPath directory and package name |
| NO_ARCH_IMAGE | No image for requested arch | Use a supported architecture or custom image URL |

## dpkg-buildpackage Errors

### Unmet Build Dependencies
\`\`\`
dpkg-checkbuilddeps: Unmet build dependencies: libfoo-dev (>= 1.0)
\`\`\`
**Fix**: \`sudo apt-get install libfoo-dev\` or add to Build-Depends and use smart sync

### dh_auto_configure Failed
\`\`\`
dh_auto_configure: error: cmake ... returned exit code 1
\`\`\`
**Fix**: Check CMakeLists.txt, install missing cmake modules/libraries

### dh_shlibdeps Error
\`\`\`
dpkg-shlibdeps: error: couldn't find library libfoo.so.1
\`\`\`
**Fix**: Add missing runtime library to Depends, or set LD_LIBRARY_PATH in override_dh_shlibdeps

### dh_install Missing Files
\`\`\`
dh_install: error: missing files: usr/bin/mytool
\`\`\`
**Fix**: Check debian/install file, verify build produces expected files, use \`dh_install --list-missing\`

### dpkg-source Quilt Error
\`\`\`
dpkg-source: error: aborting due to unexpected upstream changes
\`\`\`
**Fix**: Use \`quilt push -a && quilt refresh\` or add changes as a new patch

### Source Format Issues
\`\`\`
dpkg-source: error: can't build with source format '3.0 (quilt)'
\`\`\`
**Fix**: Ensure all changes are captured in quilt patches, or use \`3.0 (native)\` for native packages

## APT / dpkg Errors

### Package Configure Failure
\`\`\`
dpkg: error processing package foo (--configure)
\`\`\`
**Fix**: \`sudo dpkg --configure -a\` then \`sudo apt-get install -f\`

### Dependency Problems
\`\`\`
dpkg: dependency problems prevent configuration of foo
\`\`\`
**Fix**: \`sudo apt-get install -f -y\` to resolve dependencies

### Hash Sum Mismatch
\`\`\`
E: Failed to fetch ... Hash Sum mismatch
\`\`\`
**Fix**: \`sudo apt-get clean && sudo apt-get update\`

### Lock File
\`\`\`
E: Could not get lock /var/lib/dpkg/lock
\`\`\`
**Fix**: Wait for other apt process to finish, or \`sudo rm /var/lib/dpkg/lock\` (dangerous)

## Lintian Errors

### bad-distribution-in-changes-file
**Fix**: Set correct distribution in debian/changelog (unstable, bookworm, etc.)

### debian-rules-not-executable
**Fix**: \`chmod +x debian/rules\`

### shlib-missing-in-control-file
**Fix**: Add \`libfoo1\` binary package for shared library soname

### package-must-activate-ldconfig-trigger
**Fix**: Add \`-ldconfig\` to dh in debian/rules, or use debhelper compat 13+

### no-copyright-file
**Fix**: Create debian/copyright in DEP-5 format
`;

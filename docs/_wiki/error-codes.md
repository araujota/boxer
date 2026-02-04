---
title: Error Codes
description: All error codes used by Boxer tools
order: 33
---

# Error Codes

All boxer tools use `BoxerError` with a machine-readable `code` field. Errors are returned via `formatToolError()` in the format `[CODE] message`.

## VM Management Errors

| Code | Tool | Condition | Suggested Fix |
|------|------|-----------|---------------|
| `LIMA_CREATE_FAILED` | boxer_create | limactl create failed | Check disk space, valid image URL |
| `LIMA_START_FAILED` | boxer_start | limactl start failed | Delete and recreate VM |
| `LIMA_STOP_FAILED` | boxer_stop | limactl stop failed | Force stop with `limactl stop -f` |
| `LIMA_DELETE_FAILED` | boxer_destroy | limactl delete failed | Use force=true |
| `LIMA_LIST_FAILED` | boxer_status | limactl list failed | Check limactl installation |
| `LIMA_COPY_FAILED` | boxer_install_package | File copy to VM failed | Check VM is running |
| `INVALID_DISTRO` | boxer_create | Unknown distro/version | Use boxer_list_images |
| `NO_ARCH_IMAGE` | boxer_create | No image for requested arch | Use supported arch or custom URL |

## Project Detection Errors

| Code | Tool | Condition | Suggested Fix |
|------|------|-----------|---------------|
| `PROJECT_DIR_NOT_FOUND` | boxer_detect | Directory doesn't exist | Check path |
| `NOT_DEBIAN_PROJECT` | boxer_detect | No debian/control | Point to Debian source package root |
| `UNSUPPORTED_PROJECT` | boxer_detect | No known project type | Only Debian packages supported |

## Build & Sync Errors

| Code | Tool | Condition | Suggested Fix |
|------|------|-----------|---------------|
| `BUILD_DEPS_FAILED` | boxer_watch | Build dep install failed | Run apt-get update, check network |
| `INVALID_INPUT` | various | Invalid parameter | Check parameter types |

## QA Tool Errors

| Code | Tool | Condition | Suggested Fix |
|------|------|-----------|---------------|
| `LINTIAN_NOT_INSTALLED` | boxer_lint | Lintian missing, autoInstall=false | Set autoInstall=true |
| `LINTIAN_INSTALL_FAILED` | boxer_lint | apt-get install lintian failed | Check VM network |
| `LINTIAN_EXECUTION_ERROR` | boxer_lint | Lintian exit code 2 | Check target file exists |
| `AUTOPKGTEST_NOT_INSTALLED` | boxer_autopkgtest | autopkgtest missing | Set autoInstall=true |
| `AUTOPKGTEST_INSTALL_FAILED` | boxer_autopkgtest | Install failed | Check VM network |
| `AUTOPKGTEST_TESTBED_ERROR` | boxer_autopkgtest | Exit code 8 or 16 | Restart VM |
| `DCH_NOT_INSTALLED` | boxer_changelog | devscripts missing | Set autoInstall=true |
| `DCH_INSTALL_FAILED` | boxer_changelog | Install failed | Check VM network |
| `DCH_MESSAGE_REQUIRED` | boxer_changelog | No message for mutating action | Provide message parameter |
| `DCH_COMMAND_FAILED` | boxer_changelog | dch returned non-zero | Check changelog syntax |
| `PIUPARTS_INSTALL_FAILED` | boxer_piuparts | Install failed | Check VM network |

## State Management Errors

| Code | Tool | Condition | Suggested Fix |
|------|------|-----------|---------------|
| `CHECKPOINT_FAILED` | boxer_checkpoint | dpkg --get-selections failed | Check VM state |
| `CHECKPOINT_NOT_FOUND` | boxer_checkpoint | Invalid checkpoint ID | Use boxer_checkpoint list |
| `BINARY_PKG_NOT_FOUND` | boxer_install_package | No .deb matching name | Check directory and name |

## Test Framework Errors

| Code | Tool | Condition | Suggested Fix |
|------|------|-----------|---------------|
| `FRAMEWORK_NOT_INSTALLED` | boxer_test | Framework not installed | Use boxer_test_setup first |
| `FRAMEWORK_INSTALL_FAILED` | boxer_test_setup | Installation failed | Check VM network, disk space |

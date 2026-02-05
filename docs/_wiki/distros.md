# Supported Distributions

Boxer supports 14 Linux distribution versions across two package ecosystems.

## Debian/Ubuntu (APT + .deb)

| Distro | Version | Codename | Package Manager | Architectures | Image Source |
|--------|---------|----------|-----------------|---------------|--------------|
| Debian | 12 | bookworm | apt | x86_64, aarch64 | cloud.debian.org |
| Debian | 13 | trixie | apt | x86_64, aarch64 | cloud.debian.org |
| Ubuntu | 22.04 | jammy | apt | x86_64, aarch64 | cloud-images.ubuntu.com |
| Ubuntu | 24.04 | noble | apt | x86_64, aarch64 | cloud-images.ubuntu.com |

### Debian/Ubuntu Features

- **Build tools**: dpkg-buildpackage, debhelper, dh-make
- **Linting**: lintian
- **Testing**: autopkgtest (DEP-8), piuparts
- **Changelog**: dch (devscripts)
- **Repositories**: APT sources, PPAs

## Fedora/RHEL (DNF/YUM + .rpm)

| Distro | Version | Package Manager | Architectures | Image Source |
|--------|---------|-----------------|---------------|--------------|
| Fedora | 40 | dnf | x86_64, aarch64 | download.fedoraproject.org |
| Fedora | 41 | dnf | x86_64, aarch64 | download.fedoraproject.org |
| CentOS Stream | 9 | dnf | x86_64, aarch64 | cloud.centos.org |
| Rocky Linux | 8 | dnf | x86_64, aarch64 | download.rockylinux.org |
| Rocky Linux | 9 | dnf | x86_64, aarch64 | download.rockylinux.org |
| AlmaLinux | 8 | dnf | x86_64, aarch64 | repo.almalinux.org |
| AlmaLinux | 9 | dnf | x86_64, aarch64 | repo.almalinux.org |
| Amazon Linux | 2 | yum | x86_64, aarch64 | cdn.amazonlinux.com |
| Amazon Linux | 2023 | dnf | x86_64, aarch64 | cdn.amazonlinux.com |

### RPM Distro Features

- **Build tools**: rpmbuild, rpmdevtools, mock
- **Linting**: rpmlint
- **Changelog**: rpmdev-bumpspec
- **Repositories**: DNF/YUM repos, COPR (Fedora)

## Querying Available Images

```
boxer_list_images()
```

Returns all 14 distro versions with their architectures.

```
boxer_list_images(distro="fedora")
```

Returns only Fedora versions.

## Creating VMs

### Debian/Ubuntu

```
boxer_create(
  name="deb-test",
  distro="debian",
  version="12",
  packages=[{name: "build-essential"}, {name: "devscripts"}]
)
```

### Fedora/RHEL

```
boxer_create(
  name="rpm-test",
  distro="fedora",
  version="40",
  packages=[{name: "rpm-build"}, {name: "rpmdevtools"}]
)
```

### Cross-Architecture

```
boxer_create(
  name="arm-test",
  distro="rocky",
  version="9",
  arch="aarch64"
)
```

## Package Manager Commands

Boxer automatically uses the correct package manager based on distro:

| Format | Update | Install | Build Deps |
|--------|--------|---------|------------|
| deb | apt-get update | apt-get install | apt-get build-dep |
| rpm | dnf makecache | dnf install | dnf builddep |
| rpm (AL2) | yum makecache | yum install | yum-builddep |

## Image URLs

All images are official cloud images:

- **Debian**: Generic cloud images from cloud.debian.org
- **Ubuntu**: Server cloud images from cloud-images.ubuntu.com
- **Fedora**: Cloud Base images from download.fedoraproject.org
- **CentOS Stream**: GenericCloud images from cloud.centos.org
- **Rocky**: GenericCloud images from download.rockylinux.org
- **AlmaLinux**: GenericCloud images from repo.almalinux.org
- **Amazon Linux**: KVM images from cdn.amazonlinux.com

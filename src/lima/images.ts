export interface CloudImage {
  location: string;
  arch: "x86_64" | "aarch64";
}

export interface DistroVersion {
  distro: string;
  version: string;
  images: CloudImage[];
  packageFormat: "deb" | "rpm";
  packageManager: "apt" | "dnf" | "yum";
}

const IMAGES: DistroVersion[] = [
  // Debian-based distros
  {
    distro: "debian",
    version: "12",
    packageFormat: "deb",
    packageManager: "apt",
    images: [
      {
        location: "https://cloud.debian.org/images/cloud/bookworm/latest/debian-12-generic-amd64.qcow2",
        arch: "x86_64",
      },
      {
        location: "https://cloud.debian.org/images/cloud/bookworm/latest/debian-12-generic-arm64.qcow2",
        arch: "aarch64",
      },
    ],
  },
  {
    distro: "debian",
    version: "13",
    packageFormat: "deb",
    packageManager: "apt",
    images: [
      {
        location: "https://cloud.debian.org/images/cloud/trixie/daily/latest/debian-13-generic-amd64-daily.qcow2",
        arch: "x86_64",
      },
      {
        location: "https://cloud.debian.org/images/cloud/trixie/daily/latest/debian-13-generic-arm64-daily.qcow2",
        arch: "aarch64",
      },
    ],
  },
  {
    distro: "ubuntu",
    version: "22.04",
    packageFormat: "deb",
    packageManager: "apt",
    images: [
      {
        location: "https://cloud-images.ubuntu.com/releases/22.04/release/ubuntu-22.04-server-cloudimg-amd64.img",
        arch: "x86_64",
      },
      {
        location: "https://cloud-images.ubuntu.com/releases/22.04/release/ubuntu-22.04-server-cloudimg-arm64.img",
        arch: "aarch64",
      },
    ],
  },
  {
    distro: "ubuntu",
    version: "24.04",
    packageFormat: "deb",
    packageManager: "apt",
    images: [
      {
        location: "https://cloud-images.ubuntu.com/releases/24.04/release/ubuntu-24.04-server-cloudimg-amd64.img",
        arch: "x86_64",
      },
      {
        location: "https://cloud-images.ubuntu.com/releases/24.04/release/ubuntu-24.04-server-cloudimg-arm64.img",
        arch: "aarch64",
      },
    ],
  },
  // RPM-based distros
  {
    distro: "fedora",
    version: "40",
    packageFormat: "rpm",
    packageManager: "dnf",
    images: [
      {
        location: "https://download.fedoraproject.org/pub/fedora/linux/releases/40/Cloud/x86_64/images/Fedora-Cloud-Base-Generic.x86_64-40-1.14.qcow2",
        arch: "x86_64",
      },
      {
        location: "https://download.fedoraproject.org/pub/fedora/linux/releases/40/Cloud/aarch64/images/Fedora-Cloud-Base-Generic.aarch64-40-1.14.qcow2",
        arch: "aarch64",
      },
    ],
  },
  {
    distro: "fedora",
    version: "41",
    packageFormat: "rpm",
    packageManager: "dnf",
    images: [
      {
        location: "https://download.fedoraproject.org/pub/fedora/linux/releases/41/Cloud/x86_64/images/Fedora-Cloud-Base-Generic-41-1.4.x86_64.qcow2",
        arch: "x86_64",
      },
      {
        location: "https://download.fedoraproject.org/pub/fedora/linux/releases/41/Cloud/aarch64/images/Fedora-Cloud-Base-Generic-41-1.4.aarch64.qcow2",
        arch: "aarch64",
      },
    ],
  },
  {
    distro: "centos-stream",
    version: "9",
    packageFormat: "rpm",
    packageManager: "dnf",
    images: [
      {
        location: "https://cloud.centos.org/centos/9-stream/x86_64/images/CentOS-Stream-GenericCloud-9-latest.x86_64.qcow2",
        arch: "x86_64",
      },
      {
        location: "https://cloud.centos.org/centos/9-stream/aarch64/images/CentOS-Stream-GenericCloud-9-latest.aarch64.qcow2",
        arch: "aarch64",
      },
    ],
  },
  {
    distro: "rocky",
    version: "9",
    packageFormat: "rpm",
    packageManager: "dnf",
    images: [
      {
        location: "https://download.rockylinux.org/pub/rocky/9/images/x86_64/Rocky-9-GenericCloud.latest.x86_64.qcow2",
        arch: "x86_64",
      },
      {
        location: "https://download.rockylinux.org/pub/rocky/9/images/aarch64/Rocky-9-GenericCloud.latest.aarch64.qcow2",
        arch: "aarch64",
      },
    ],
  },
  {
    distro: "rocky",
    version: "8",
    packageFormat: "rpm",
    packageManager: "dnf",
    images: [
      {
        location: "https://download.rockylinux.org/pub/rocky/8/images/x86_64/Rocky-8-GenericCloud.latest.x86_64.qcow2",
        arch: "x86_64",
      },
      {
        location: "https://download.rockylinux.org/pub/rocky/8/images/aarch64/Rocky-8-GenericCloud.latest.aarch64.qcow2",
        arch: "aarch64",
      },
    ],
  },
  {
    distro: "almalinux",
    version: "9",
    packageFormat: "rpm",
    packageManager: "dnf",
    images: [
      {
        location: "https://repo.almalinux.org/almalinux/9/cloud/x86_64/images/AlmaLinux-9-GenericCloud-latest.x86_64.qcow2",
        arch: "x86_64",
      },
      {
        location: "https://repo.almalinux.org/almalinux/9/cloud/aarch64/images/AlmaLinux-9-GenericCloud-latest.aarch64.qcow2",
        arch: "aarch64",
      },
    ],
  },
  {
    distro: "almalinux",
    version: "8",
    packageFormat: "rpm",
    packageManager: "dnf",
    images: [
      {
        location: "https://repo.almalinux.org/almalinux/8/cloud/x86_64/images/AlmaLinux-8-GenericCloud-latest.x86_64.qcow2",
        arch: "x86_64",
      },
      {
        location: "https://repo.almalinux.org/almalinux/8/cloud/aarch64/images/AlmaLinux-8-GenericCloud-latest.aarch64.qcow2",
        arch: "aarch64",
      },
    ],
  },
  {
    distro: "amazon-linux",
    version: "2023",
    packageFormat: "rpm",
    packageManager: "dnf",
    images: [
      {
        location: "https://cdn.amazonlinux.com/al2023/os-images/2023.6.20241212.0/kvm/al2023-kvm-2023.6.20241212.0-kernel-6.1-x86_64.xfs.gpt.qcow2",
        arch: "x86_64",
      },
      {
        location: "https://cdn.amazonlinux.com/al2023/os-images/2023.6.20241212.0/kvm-arm64/al2023-kvm-2023.6.20241212.0-kernel-6.1-arm64.xfs.gpt.qcow2",
        arch: "aarch64",
      },
    ],
  },
  {
    distro: "amazon-linux",
    version: "2",
    packageFormat: "rpm",
    packageManager: "yum",
    images: [
      {
        location: "https://cdn.amazonlinux.com/os-images/2.0.20241212.0/kvm/amzn2-kvm-2.0.20241212.0-x86_64.xfs.gpt.qcow2",
        arch: "x86_64",
      },
      {
        location: "https://cdn.amazonlinux.com/os-images/2.0.20241212.0/kvm-arm64/amzn2-kvm-2.0.20241212.0-arm64.xfs.gpt.qcow2",
        arch: "aarch64",
      },
    ],
  },
];

// RPM-based distro identifiers
const RPM_DISTROS = new Set([
  "fedora",
  "centos-stream",
  "rocky",
  "almalinux",
  "amazon-linux",
  "rhel",
  "oracle-linux",
]);

export function getImage(distro: string, version: string): DistroVersion | undefined {
  return IMAGES.find(
    (i) => i.distro === distro.toLowerCase() && i.version === version
  );
}

export function listDistros(): Array<{ distro: string; version: string }> {
  return IMAGES.map((i) => ({ distro: i.distro, version: i.version }));
}

export function getAllImages(): DistroVersion[] {
  return [...IMAGES];
}

export function imageFromCustomUrl(url: string): CloudImage[] {
  let arch: "x86_64" | "aarch64";
  const lower = url.toLowerCase();
  if (lower.includes("arm64") || lower.includes("aarch64")) {
    arch = "aarch64";
  } else if (lower.includes("amd64") || lower.includes("x86_64")) {
    arch = "x86_64";
  } else {
    arch = process.arch === "arm64" ? "aarch64" : "x86_64";
  }
  return [{ location: url, arch }];
}

export function getPackageFormat(distro: string): "deb" | "rpm" {
  const lower = distro.toLowerCase();
  if (RPM_DISTROS.has(lower)) {
    return "rpm";
  }
  // Check if it's in our image registry
  const image = IMAGES.find((i) => i.distro === lower);
  return image?.packageFormat ?? "deb";
}

export function getPackageManager(distro: string): "apt" | "dnf" | "yum" {
  const lower = distro.toLowerCase();
  // Check image registry first
  const image = IMAGES.find((i) => i.distro === lower);
  if (image) {
    return image.packageManager;
  }
  // Fallback based on known distros
  if (lower === "amazon-linux") {
    return "yum"; // AL2 uses yum by default
  }
  if (RPM_DISTROS.has(lower)) {
    return "dnf";
  }
  return "apt";
}

export function isRpmDistro(distro: string): boolean {
  return getPackageFormat(distro) === "rpm";
}

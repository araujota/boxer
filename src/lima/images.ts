export interface CloudImage {
  location: string;
  arch: "x86_64" | "aarch64";
}

export interface DistroVersion {
  distro: string;
  version: string;
  images: CloudImage[];
}

const IMAGES: DistroVersion[] = [
  {
    distro: "debian",
    version: "12",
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
];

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

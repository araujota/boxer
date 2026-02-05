import { stringify } from "yaml";
import { getImage, listDistros, imageFromCustomUrl, getPackageFormat, getPackageManager } from "./images.js";
import { BoxerError } from "../utils/errors.js";
import { formatPkgSpec, type PackageSpec } from "../config/vm-config.js";

export interface LimaConfigOptions {
  name: string;
  distro: string;
  version: string;
  cpus?: number;
  memory?: string;
  disk?: string;
  packages?: PackageSpec[];
  customImageUrl?: string;
  provisionScripts?: string[];
  enableCcache?: boolean;
  arch?: "x86_64" | "aarch64";
}

export function generateLimaYaml(options: LimaConfigOptions): string {
  let images;

  if (options.customImageUrl) {
    images = imageFromCustomUrl(options.customImageUrl);
  } else {
    const image = getImage(options.distro, options.version);
    if (!image) {
      const available = listDistros()
        .map((d) => `${d.distro}:${d.version}`)
        .join(", ");
      throw new BoxerError(
        `Unknown distro/version: ${options.distro} ${options.version}`,
        "INVALID_DISTRO",
        `Available: ${available}`
      );
    }
    images = image.images;
  }

  // Filter images by arch if specified
  if (options.arch) {
    const filtered = images.filter((img) => img.arch === options.arch);
    if (filtered.length === 0) {
      throw new BoxerError(
        `No image available for arch "${options.arch}" with ${options.distro} ${options.version}`,
        "NO_ARCH_IMAGE"
      );
    }
    images = filtered;
  }

  const packageFormat = getPackageFormat(options.distro);
  const pm = getPackageManager(options.distro);
  const provisionEntries: Array<{ mode: string; script: string }> = [];

  if (packageFormat === "deb") {
    // APT-based provisioning (Debian/Ubuntu)
    provisionEntries.push({
      mode: "system",
      script: [
        "#!/bin/bash",
        "set -eux -o pipefail",
        "apt-get update -qq",
        "apt-get install -y -qq systemd-journal-remote",
      ].join("\n"),
    });

    // ccache setup for deb (default: enabled)
    const enableCcache = options.enableCcache ?? true;
    if (enableCcache) {
      provisionEntries.push({
        mode: "system",
        script: [
          "#!/bin/bash",
          "set -eux -o pipefail",
          "apt-get install -y -qq ccache",
          'echo "export PATH=/usr/lib/ccache:$PATH" >> /etc/profile.d/ccache.sh',
          "chmod +x /etc/profile.d/ccache.sh",
        ].join("\n"),
      });
    }

    if (options.packages && options.packages.length > 0) {
      const pkgArgs = options.packages.map((p) => formatPkgSpec(p.name, p.version));
      provisionEntries.push({
        mode: "system",
        script: [
          "#!/bin/bash",
          "set -eux -o pipefail",
          `apt-get install -y -qq ${pkgArgs.join(" ")}`,
        ].join("\n"),
      });
    }
  } else {
    // DNF/YUM-based provisioning (Fedora/RHEL/CentOS/Rocky/Alma/Amazon Linux)
    provisionEntries.push({
      mode: "system",
      script: [
        "#!/bin/bash",
        "set -eux -o pipefail",
        `${pm} install -y systemd-journal-remote`,
      ].join("\n"),
    });

    // ccache setup for rpm (default: enabled)
    const enableCcache = options.enableCcache ?? true;
    if (enableCcache) {
      provisionEntries.push({
        mode: "system",
        script: [
          "#!/bin/bash",
          "set -eux -o pipefail",
          `${pm} install -y ccache`,
          'echo "export PATH=/usr/lib64/ccache:$PATH" >> /etc/profile.d/ccache.sh',
          "chmod +x /etc/profile.d/ccache.sh",
        ].join("\n"),
      });
    }

    if (options.packages && options.packages.length > 0) {
      const pkgArgs = options.packages.map((p) => formatPkgSpec(p.name, p.version));
      provisionEntries.push({
        mode: "system",
        script: [
          "#!/bin/bash",
          "set -eux -o pipefail",
          `${pm} install -y ${pkgArgs.join(" ")}`,
        ].join("\n"),
      });
    }
  }

  if (options.provisionScripts) {
    for (const script of options.provisionScripts) {
      provisionEntries.push({ mode: "system", script });
    }
  }

  const config: Record<string, unknown> = {
    images: images.map((img) => ({
      location: img.location,
      arch: img.arch,
    })),
    cpus: options.cpus ?? 2,
    memory: options.memory ?? "2GiB",
    disk: options.disk ?? "10GiB",
    mountType: "reverse-sshfs",
    provision: provisionEntries,
  };

  // Add arch override if specified (for cross-architecture builds)
  if (options.arch) {
    config.arch = options.arch;
  }

  return stringify(config);
}

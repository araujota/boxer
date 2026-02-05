import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { DEBIAN_PACKAGING_REFERENCE } from "./debian-packaging-ref.js";
import { BOXER_WORKFLOW_GUIDE } from "./boxer-workflow-guide.js";
import { TEST_WRITING_GUIDE } from "./test-writing-guide.js";
import { CONTROL_TEMPLATES } from "./control-templates.js";
import { COMMON_ERRORS } from "./common-errors.js";
import { RPM_PACKAGING_REFERENCE } from "./rpm-packaging-ref.js";
import { RPM_SPEC_TEMPLATES } from "./rpm-spec-templates.js";
import { registerVmStateResource } from "./vm-state.js";

export function registerResources(server: McpServer): void {
  // Static resources - Debian
  server.resource(
    "debian-packaging-ref",
    "boxer://reference/debian-packaging",
    {
      description: "Comprehensive Debian packaging reference (control fields, rules, changelog, lintian, DEP-5)",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: DEBIAN_PACKAGING_REFERENCE,
        },
      ],
    })
  );

  server.resource(
    "control-templates",
    "boxer://reference/control-templates",
    {
      description: "Complete debian/control templates for CLI, daemon, library, Python, metapackage, and config packages",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: CONTROL_TEMPLATES,
        },
      ],
    })
  );

  // Static resources - RPM
  server.resource(
    "rpm-packaging-ref",
    "boxer://reference/rpm-packaging",
    {
      description: "Comprehensive RPM packaging reference (spec file structure, macros, rpmlint, changelog)",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: RPM_PACKAGING_REFERENCE,
        },
      ],
    })
  );

  server.resource(
    "rpm-spec-templates",
    "boxer://reference/rpm-spec-templates",
    {
      description: "Complete RPM spec file templates for CLI, daemon, library, Python, Go, and Rust packages",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: RPM_SPEC_TEMPLATES,
        },
      ],
    })
  );

  // Shared resources
  server.resource(
    "boxer-workflows",
    "boxer://reference/boxer-workflows",
    {
      description: "Boxer tool inventory and workflow guide (new package, upstream release, backport, NMU, QA)",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: BOXER_WORKFLOW_GUIDE,
        },
      ],
    })
  );

  server.resource(
    "test-writing",
    "boxer://reference/test-writing",
    {
      description: "Guide for writing tests with testinfra, BeakerLib, autopkgtest, and Molecule",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: TEST_WRITING_GUIDE,
        },
      ],
    })
  );

  server.resource(
    "common-errors",
    "boxer://reference/common-errors",
    {
      description: "Error-to-solution mapping for boxer, dpkg-buildpackage, rpmbuild, APT, DNF, and lintian/rpmlint errors",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: COMMON_ERRORS,
        },
      ],
    })
  );

  // Dynamic resource
  registerVmStateResource(server);
}

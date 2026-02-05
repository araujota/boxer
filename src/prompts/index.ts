import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerPackageFromScratch } from "./package-from-scratch.js";
import { registerNewUpstreamRelease } from "./new-upstream-release.js";
import { registerFullQaPipeline } from "./full-qa-pipeline.js";
import { registerDebugBuildFailure } from "./debug-build-failure.js";
import { registerPrepareUpload } from "./prepare-upload.js";
import { registerBackport } from "./backport.js";
import { registerFixLintian } from "./fix-lintian.js";
import { registerRpmPackageFromScratch } from "./rpm-package-from-scratch.js";

export function registerPrompts(server: McpServer): void {
  // Debian prompts
  registerPackageFromScratch(server);
  registerNewUpstreamRelease(server);
  registerFullQaPipeline(server);
  registerDebugBuildFailure(server);
  registerPrepareUpload(server);
  registerBackport(server);
  registerFixLintian(server);

  // RPM prompts
  registerRpmPackageFromScratch(server);
}

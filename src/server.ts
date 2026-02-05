import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerTools } from "./tools/index.js";
import { registerResources } from "./resources/index.js";
import { registerPrompts } from "./prompts/index.js";
import { checkPrerequisites } from "./utils/prerequisites.js";
import { recoverSessions } from "./state/session-recovery.js";
import { cleanupOrphanedTempFiles } from "./utils/cleanup.js";

const server = new McpServer({
  name: "boxer",
  version: "1.0.0",
});

registerTools(server);
registerResources(server);
registerPrompts(server);

async function main() {
  await checkPrerequisites();

  // Clean up any orphaned temp files from previous sessions
  const cleanupResult = await cleanupOrphanedTempFiles();
  if (cleanupResult.removed.length > 0) {
    console.error(`Cleaned up ${cleanupResult.removed.length} orphaned temp file(s)`);
  }

  await recoverSessions();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Boxer MCP server failed to start:", error);
  process.exit(1);
});

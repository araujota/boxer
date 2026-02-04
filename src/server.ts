import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerTools } from "./tools/index.js";
import { registerResources } from "./resources/index.js";
import { registerPrompts } from "./prompts/index.js";
import { checkPrerequisites } from "./utils/prerequisites.js";
import { recoverSessions } from "./state/session-recovery.js";

const server = new McpServer({
  name: "boxer",
  version: "0.1.0",
});

registerTools(server);
registerResources(server);
registerPrompts(server);

async function main() {
  await checkPrerequisites();
  await recoverSessions();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Boxer MCP server failed to start:", error);
  process.exit(1);
});

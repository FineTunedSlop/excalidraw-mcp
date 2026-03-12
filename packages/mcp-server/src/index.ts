import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { BridgeClient } from "./bridge-client.js";
import { registerTools } from "./tools.js";

const WS_URL = process.env.WS_URL ?? "ws://localhost:5173/ws";

async function main() {
  const bridge = new BridgeClient(WS_URL);

  const server = new McpServer({
    name: "excalidraw",
    version: "0.0.1",
  });

  registerTools(server, bridge);

  // Start WS connection loop (reconnects forever in background)
  bridge.start();

  // Start MCP stdio transport
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[mcp] server started on stdio");
}

main().catch((err) => {
  console.error("[mcp] fatal:", err);
  process.exit(1);
});

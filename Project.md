# Project: Excalidraw MCP Server

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Frontend | React + Vite + @excalidraw/excalidraw | React 18, Vite 6 |
| MCP Server | @modelcontextprotocol/sdk + zod + ws | - |
| Dev Runtime | tsx | - |
| Monorepo | npm workspaces | - |
| Testing | Vitest | - |

## Development

```bash
# Start frontend
npm run dev -w packages/frontend

# MCP server is started automatically by Claude Code via .mcp.json

# Run unit tests
npm test -w packages/frontend

# Run E2E tests (requires running frontend + browser tab open)
npm run test:e2e -w packages/mcp-server
```

## MCP Server Configuration

`.mcp.json` (project root):
```json
{
  "mcpServers": {
    "excalidraw": {
      "command": "npx",
      "args": ["tsx", "packages/mcp-server/src/index.ts"]
    }
  }
}
```

## Features

- 10 MCP tools: CRUD, connect, batch, save/load, PNG export, summary
- 7 element types: rectangle, ellipse, diamond, text, arrow, line, frame
- Full style support: stroke, fill, roughness, font, roundness, points
- Arrow connections with automatic anchor calculation and manual anchor override
- Custom element IDs and group support (groupIds)
- Auto-save to localStorage, export/import `.excalidraw` files
- CLI tool for direct testing without MCP (`npx tsx packages/mcp-server/src/cli.ts`)
- Browser auto-reconnect + HMR-safe API references

## Test Coverage

- **Unit tests**: 57 tests in `packages/frontend/src/ws-handler.test.ts`
  - baseProps, resolveRoundness, createExcalidrawElement, autoAnchors, anchorToAbsolute, applyUpdate, simplifyElement
- **E2E tests**: 15 tests in `packages/mcp-server/src/e2e.test.ts`
  - Full pipeline via BridgeClient → Relay → Browser: CRUD, all element types, connect_elements, batch, save/load, PNG export

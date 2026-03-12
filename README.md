# excalidraw-mcp

An MCP server that lets AI assistants (like Claude Code) collaborate with you on a live [Excalidraw](https://excalidraw.com) canvas — creating diagrams, brainstorming, and visualizing ideas in real time.

<!-- TODO: Add screenshot here -->

## How it works

```
Claude Code ──stdio──> MCP Server ──WebSocket──> Vite Relay ──WebSocket──> Browser (Excalidraw)
```

The AI assistant uses MCP tools to create, update, connect, and delete elements on the canvas. You see changes live in the browser and can edit the canvas simultaneously.

## Features

- **10 MCP tools**: create, update, delete, connect elements, batch operations, save/load scenes, PNG export
- **7 element types**: rectangle, ellipse, diamond, text, arrow, line, frame
- **Full styling**: stroke, fill, roughness, font, roundness, dashed/dotted lines
- **Smart arrow connections**: automatic anchor point calculation with manual override
- **Live collaboration**: AI and human work on the same canvas simultaneously
- **Persistence**: auto-save to localStorage, import/export `.excalidraw` files

## Quick Start

### Prerequisites

- Node.js 18+
- npm 9+
- A browser

### Setup

```bash
git clone https://github.com/YOUR_USERNAME/excalidraw-mcp.git
cd excalidraw-mcp
npm install
```

### Run the frontend

```bash
npm run dev -w packages/frontend
```

Open http://localhost:5173 in your browser.

### Configure Claude Code

Add to your project's `.mcp.json` (already included in this repo):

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

Claude Code will automatically start the MCP server when it needs it.

### Try it

With the frontend running and Claude Code configured, ask Claude:

> "Draw a flowchart showing how a user logs in"

## MCP Tools

| Tool | Description |
|------|-------------|
| `get_visible_elements` | Get all elements as simplified JSON |
| `create_element` | Create a shape, text, arrow, line, or frame |
| `update_element` | Change properties of an existing element |
| `delete_element` | Remove an element |
| `connect_elements` | Connect two elements with an arrow |
| `get_scene_summary` | Text summary of the canvas |
| `save_scene` | Save canvas to `.excalidraw` file |
| `load_scene` | Load `.excalidraw` file onto canvas |
| `export_png` | Export canvas as PNG image |
| `batch` | Execute multiple commands atomically |

## Example

Here's what a batch of MCP tool calls looks like to create a simple diagram with 4 elements and 7 connections:

```json
{
  "commands": [
    { "type": "create_element", "element": { "type": "rectangle", "id": "user", "x": 300, "y": 0, "width": 160, "height": 80, "label": "User", "backgroundColor": "#a5d8ff" } },
    { "type": "create_element", "element": { "type": "rectangle", "id": "api", "x": 300, "y": 200, "width": 160, "height": 80, "label": "API Gateway", "backgroundColor": "#b2f2bb" } },
    { "type": "create_element", "element": { "type": "ellipse", "id": "auth", "x": 80, "y": 350, "width": 160, "height": 80, "label": "Auth Service", "backgroundColor": "#ffec99" } },
    { "type": "create_element", "element": { "type": "ellipse", "id": "db", "x": 520, "y": 350, "width": 160, "height": 80, "label": "Database", "backgroundColor": "#ffc9c9" } },

    { "type": "connect_elements", "connection": { "startId": "user", "endId": "api", "label": "request" } },
    { "type": "connect_elements", "connection": { "startId": "api", "endId": "auth", "label": "validate" } },
    { "type": "connect_elements", "connection": { "startId": "api", "endId": "db", "label": "query" } },
    { "type": "connect_elements", "connection": { "startId": "auth", "endId": "api", "label": "token", "strokeStyle": "dashed" } },
    { "type": "connect_elements", "connection": { "startId": "db", "endId": "api", "label": "result", "strokeStyle": "dashed" } },
    { "type": "connect_elements", "connection": { "startId": "api", "endId": "user", "label": "response", "startAnchor": [1, 0.3], "endAnchor": [1, 0.7] } },
    { "type": "connect_elements", "connection": { "startId": "auth", "endId": "db", "label": "lookup", "strokeStyle": "dotted" } }
  ]
}
```

This creates 4 elements (User, API Gateway, Auth Service, Database) with 7 connections between them — including labeled arrows with different styles and explicit anchor points.

## Project Structure

```
packages/
├── shared/       # TypeScript types and WebSocket protocol definitions
├── frontend/     # React + Vite + Excalidraw browser app
└── mcp-server/   # MCP server, CLI tool, and tests
```

## Testing

```bash
# Unit tests (57 tests)
npm test -w packages/frontend

# E2E tests (15 tests, requires running frontend + open browser tab)
npm run test:e2e -w packages/mcp-server
```

## Architecture

See [Design.md](Design.md) for the full architecture documentation, WebSocket protocol specification, and implementation details.

## License

[MIT](LICENSE)

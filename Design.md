# Design: Excalidraw MCP Server

## Goal

MCP server that enables Claude Code to collaborate with the user on a live Excalidraw canvas (brainstorming, diagrams, visualizations).

## Architecture

```
Claude Code ──stdio──> MCP Server ──WS──> Vite WS Plugin (Relay) <──WS── Browser (Excalidraw)
```

### Components

**MCP Server** (`packages/mcp-server/`)
- stdio transport for Claude Code (standard MCP protocol)
- WebSocket client, connects to the relay at `ws://localhost:5173/ws`
- Promise-based request/response via requestId + timeout (5s)
- Reconnect logic if browser has not started yet

**CLI** (`packages/mcp-server/src/cli.ts`)
- Command-line tool for directly testing all features without MCP
- Connects as `role: "mcp"` to the relay and sends individual commands
- Usage: `npx tsx packages/mcp-server/src/cli.ts <command> [args...]`

**Vite WS Plugin / Relay** (`packages/frontend/vite-ws-plugin.ts`)
- Hooks into Vite's HTTP server, provides WebSocket endpoint at `/ws`
- Manages two clients: one with `role: "browser"`, one with `role: "mcp"`
- Forwards messages between both clients (pure relay, no logic)
- ~30 lines of code

**Browser / Frontend** (`packages/frontend/`)
- React app with `@excalidraw/excalidraw` component
- `App.tsx` renders Excalidraw and stores the API reference (`excalidrawAPI`)
- `ws-handler.ts` opens WebSocket to the relay, registers as `role: "browser"`
- Receives commands, executes them against the Excalidraw API, sends results back
- Auto-reconnect on connection loss, HMR-safe API references via `window` object
- Auto-save to localStorage, export/import `.excalidraw` files, PNG export via `exportToBlob`
- Excalidraw itself knows nothing about the WebSocket — our code is the intermediary

**Shared** (`packages/shared/`)
- TypeScript types and protocol definitions, used by both sides

### Why Vite?

Vite is a build tool / dev server for web frontends. It starts a local HTTP server (localhost:5173) with Hot Module Replacement. We use Vite's plugin system to provide a WebSocket endpoint on the same server — no separate WS server needed.

### Why a Relay instead of a direct connection?

The MCP server runs as a Node.js process (launched by Claude Code), the browser as a web app. A direct connection would mean one of them has to start a WS server. The relay on the Vite dev server is simpler: both sides are WS clients, the relay just forwards messages.

## WebSocket Protocol

All messages are JSON.

### Registration (on connect)

```typescript
{ type: "register"; role: "browser" | "mcp" }
```

### MCP Server → Browser

```typescript
{ type: "get_elements"; requestId: string }
{ type: "create_element"; requestId: string; element: ElementParams }
{ type: "update_element"; requestId: string; update: UpdateElementParams }
{ type: "delete_element"; requestId: string; elementId: string }
{ type: "connect_elements"; requestId: string; connection: ConnectParams }
{ type: "get_summary"; requestId: string }
{ type: "export_scene"; requestId: string }
{ type: "import_scene"; requestId: string; elements: unknown[] }
{ type: "export_png"; requestId: string }
{ type: "batch"; requestId: string; commands: CommandMessage[] }
```

### Browser → MCP Server

```typescript
{ type: "response"; requestId: string; data: unknown }
{ type: "error"; requestId: string; message: string }
```

## MCP Tools

| Tool | Description |
|------|-------------|
| `get_visible_elements` | All elements as simplified JSON (id, type, x, y, width, height, text, label, strokeColor, boundElements, bindings) |
| `create_element` | Create element (type: rectangle/ellipse/diamond/text/arrow/line/frame). Optional custom ID, label, style properties, groupIds |
| `update_element` | Change properties of an existing element (position, size, color, text, label, style) |
| `delete_element` | Delete element by ID |
| `connect_elements` | Connect two elements with an arrow, optional label, style and anchor points (startAnchor/endAnchor as [x,y] 0-1) |
| `get_scene_summary` | Text summary: element count, types, viewport info |
| `save_scene` | Save canvas as .excalidraw file |
| `load_scene` | Load .excalidraw file onto canvas (replaces content) |
| `export_png` | Export canvas as PNG |
| `batch` | Execute multiple commands atomically |

## Element Creation

Excalidraw elements have many required fields. `ws-handler.ts` contains a factory function that sets sensible defaults (strokeColor, backgroundColor, roughness, etc.). The MCP server sends only the desired properties, the browser fills in the rest.

### Element Types

`rectangle`, `ellipse`, `diamond`, `text`, `arrow`, `line`, `frame`

### Style Properties

| Property | Values | Default |
|----------|--------|---------|
| `strokeStyle` | solid, dashed, dotted | solid |
| `strokeWidth` | number | 2 |
| `roughness` | 0=clean, 1=default, 2=rough | 1 |
| `fontSize` | number | 20 |
| `fontFamily` | 1=normal, 3=monospace | 1 |
| `fillStyle` | solid, hachure, cross-hatch | solid |
| `roundness` | null=sharp, number=radius | null |
| `points` | [[x,y],...] for line/arrow | - |
| `groupIds` | string array for grouping | - |

### Arrow Anchor Points (connect_elements)

`connect_elements` supports optional `startAnchor` and `endAnchor` parameters as normalized `[x, y]` coordinates (0-1), relative to the shape:

| Anchor | Position |
|--------|----------|
| `[0, 0.5]` | Left center |
| `[1, 0.5]` | Right center |
| `[0.5, 0]` | Top center |
| `[0.5, 1]` | Bottom center |
| `[1, 0]` | Top right |
| `[0, 1]` | Bottom left |

Without explicit anchors, the anchor points are calculated automatically based on the relative position of the shapes (closest side). The calculation accounts for the shape type (ellipse, diamond, rectangle) and places the arrow start/end point on the actual edge.

### Arrow Bindings — Internals

Excalidraw connects arrows to shapes via `startBinding`/`endBinding` objects:

```typescript
{
  elementId: string;   // ID of the bound shape
  focus: number;       // offset from center (-1 to 1), 0 = centered
  gap: number;         // distance between arrow end and shape edge
  fixedPoint: [x, y];  // normalized coordinates (0-1), determines anchor point
}
```

**Key insights:**

- `fixedPoint: null` + `focus: 0` causes the arrow to pass through the shape center, crossing through label text
- Solution: always set `fixedPoint` correctly (e.g. `[1, 0.5]` for right-center) and calculate the arrow start/end point on the shape edge using `anchorToAbsolute()`
- `anchorToAbsolute()` computes the edge point per shape type:
  - **Rectangle/Frame**: ray-casting from center, scaling to edge
  - **Ellipse**: angle calculation with `atan2`, point on ellipse equation
  - **Diamond**: ray to diamond perimeter (`|x/hw| + |y/hh| = 1`)

**Auto-anchor heuristic (`autoAnchors`):**

Calculates the optimal connection side automatically based on the gap between shape edges:

- Computes horizontal and vertical gaps between the nearest edges
- The axis with the larger gap determines the connection direction
- A center-distance-based heuristic (`|dx| >= |dy|`) fails for fan-out scenarios (e.g. hub shape with multiple diagonal connections); the edge-gap heuristic correctly picks vertical even when centers are diagonal

### updateScene Behavior

`excalidrawAPI.updateScene({ elements })` replaces the entire element list — no merging occurs. Therefore, when adding/deleting, the current list must always be read, modified, and written back in full:

```typescript
// Adding
const existing = excalidrawAPI.getSceneElements();
excalidrawAPI.updateScene({ elements: [...existing, newElement] });

// Deleting
const filtered = excalidrawAPI.getSceneElements().filter(e => e.id !== targetId);
excalidrawAPI.updateScene({ elements: filtered });
```

## Project Structure

```
excalidraw-mcp/
├── package.json                    # npm workspaces
├── tsconfig.base.json
├── packages/
│   ├── shared/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── types.ts            # Element types, ElementParams
│   │       └── protocol.ts         # WS message definitions
│   ├── mcp-server/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts            # MCP server + WS client startup
│   │       ├── tools.ts            # Tool definitions & handlers
│   │       ├── bridge-client.ts    # Promise-based WS client
│   │       ├── cli.ts              # CLI for direct testing
│   │       └── e2e.test.ts         # End-to-end tests
│   └── frontend/
│       ├── package.json
│       ├── tsconfig.json
│       ├── vite.config.ts
│       ├── vite-ws-plugin.ts       # WS relay
│       ├── index.html
│       └── src/
│           ├── main.tsx
│           ├── App.tsx             # Excalidraw + WS handler
│           ├── ws-handler.ts       # Commands against Excalidraw API
│           └── ws-handler.test.ts  # Unit tests (57 tests)
├── docs/
│   └── architecture-diagram.excalidraw
```

## Not Yet Implemented

- Viewport filtering (all elements are returned regardless of viewport)
- Spatial semantics ("to the right of", "above")
- Selection model (get/set_selection)
- find_objects, describe_scene (extended)
- Production build

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Excalidraw elements have many required fields | Factory function with sensible defaults in the browser |
| WS timing (MCP starts before browser) | Reconnect logic with retries in bridge-client |
| Excalidraw npm has complex peer deps | Pin version, `--legacy-peer-deps` if needed |
| updateScene replaces instead of merging | Always read current elements, then modify |

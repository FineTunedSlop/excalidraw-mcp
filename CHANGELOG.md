# Changelog

## Development Milestones

### Phase 1: Walking Skeleton
- [x] Project scaffolding (monorepo with npm workspaces)
- [x] Frontend with Excalidraw
- [x] WebSocket bridge (Vite plugin)
- [x] Browser WS handler
- [x] MCP server
- [x] Claude Code integration (.mcp.json)

### Phase 2: Extended Features
- [x] Additional element types: diamond, line, frame
- [x] Style properties: strokeStyle, strokeWidth, roughness, fontSize, fontFamily, fillStyle, roundness, points
- [x] Custom IDs + group support (groupIds)
- [x] update_element, connect_elements
- [x] Persistence: auto-save to localStorage, export/import .excalidraw files
- [x] PNG export via exportToBlob
- [x] Batch commands (multiple operations atomically)
- [x] Browser reconnect + HMR-safe API references
- [x] CLI tool for direct testing

### Phase 3: Quality & Documentation
- [x] Skill file for Claude Code (MCP-based, replaces old JSON+Playwright approach)
- [x] Unit tests: 57 tests for ws-handler (Vitest)
- [x] E2E tests: 15 tests via BridgeClient pipeline
- [x] Architecture diagram (docs/architecture-diagram.excalidraw)
- [x] Arrow binding documentation in Design.md

## Key Design Decisions

### Arrow Anchor Heuristic
The original center-distance heuristic (`|dx| >= |dy|`) for auto-calculating arrow anchors failed for fan-out scenarios (e.g. a hub shape with multiple diagonal connections). Replaced with an edge-gap heuristic that computes the gap between nearest shape edges — the axis with the larger gap determines the connection direction.

### Skill Migration
Originally used a Playwright-based renderer with JSON scene definitions. Migrated to MCP-based approach where Claude Code uses MCP tools directly on the live canvas. The old Playwright renderer and JSON templates were removed.

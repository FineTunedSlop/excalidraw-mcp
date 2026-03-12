import fs from "node:fs";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { BridgeClient } from "./bridge-client.js";

const strokeStyleEnum = z.enum(["solid", "dashed", "dotted"]).optional();
const fillStyleEnum = z.enum(["solid", "hachure", "cross-hatch"]).optional();

export function registerTools(server: McpServer, bridge: BridgeClient) {
  server.tool(
    "get_visible_elements",
    "Get all elements on the Excalidraw canvas as simplified JSON (id, type, x, y, width, height, text, label, strokeColor, boundElements, bindings)",
    {},
    async () => {
      const data = await bridge.send({ type: "get_elements" });
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  server.tool(
    "create_element",
    "Create an element on the Excalidraw canvas. Types: rectangle, ellipse, diamond, text, arrow, line, frame. Shapes can have a label.",
    {
      type: z.enum(["rectangle", "ellipse", "diamond", "text", "arrow", "line", "frame"]).describe("Element type"),
      id: z.string().optional().describe("Custom element ID (auto-generated if omitted)"),
      x: z.number().describe("X position"),
      y: z.number().describe("Y position"),
      width: z.number().optional().describe("Width (default 200)"),
      height: z.number().optional().describe("Height (default 100)"),
      text: z.string().optional().describe("Text content (for text elements)"),
      label: z.string().optional().describe("Label inside shape (for rectangle/ellipse/diamond)"),
      name: z.string().optional().describe("Frame name (for frame elements)"),
      groupIds: z.array(z.string()).optional().describe("Group IDs for grouping elements"),
      strokeColor: z.string().optional().describe("Stroke color (default #1e1e1e)"),
      backgroundColor: z.string().optional().describe("Background color (default transparent)"),
      strokeStyle: strokeStyleEnum.describe("Stroke style (default solid)"),
      strokeWidth: z.number().optional().describe("Stroke width (default 2)"),
      roughness: z.number().optional().describe("Roughness: 0=clean, 1=default, 2=rough"),
      fontSize: z.number().optional().describe("Font size (default 20)"),
      fontFamily: z.number().optional().describe("Font family: 1=normal, 3=monospace"),
      fillStyle: fillStyleEnum.describe("Fill style (default solid)"),
      points: z.array(z.tuple([z.number(), z.number()])).optional().describe("Points array for line/arrow [[x,y],...]"),
      roundness: z.number().nullable().optional().describe("Corner roundness (null=sharp, number=radius)"),
    },
    async (params) => {
      const data = await bridge.send({ type: "create_element", element: params });
      return {
        content: [{ type: "text", text: JSON.stringify(data) }],
      };
    }
  );

  server.tool(
    "update_element",
    "Update properties of an existing element (position, size, color, text, label, style)",
    {
      id: z.string().describe("Element ID to update"),
      x: z.number().optional().describe("New X position"),
      y: z.number().optional().describe("New Y position"),
      width: z.number().optional().describe("New width"),
      height: z.number().optional().describe("New height"),
      text: z.string().optional().describe("New text (for text elements)"),
      label: z.string().optional().describe("New label (for shapes with bound text)"),
      name: z.string().optional().describe("New frame name"),
      groupIds: z.array(z.string()).optional().describe("New group IDs"),
      strokeColor: z.string().optional().describe("New stroke color"),
      backgroundColor: z.string().optional().describe("New background color"),
      strokeStyle: strokeStyleEnum.describe("New stroke style"),
      strokeWidth: z.number().optional().describe("New stroke width"),
      roughness: z.number().optional().describe("New roughness"),
      fontSize: z.number().optional().describe("New font size"),
      fontFamily: z.number().optional().describe("New font family"),
      fillStyle: fillStyleEnum.describe("New fill style"),
      points: z.array(z.tuple([z.number(), z.number()])).optional().describe("New points array"),
    },
    async (params) => {
      const data = await bridge.send({ type: "update_element", update: params });
      return {
        content: [{ type: "text", text: JSON.stringify(data) }],
      };
    }
  );

  server.tool(
    "delete_element",
    "Delete an element from the Excalidraw canvas by ID",
    {
      elementId: z.string().describe("ID of the element to delete"),
    },
    async ({ elementId }) => {
      const data = await bridge.send({ type: "delete_element", elementId });
      return {
        content: [{ type: "text", text: JSON.stringify(data) }],
      };
    }
  );

  server.tool(
    "connect_elements",
    "Connect two elements with an arrow. Optional label on the arrow.",
    {
      startId: z.string().describe("ID of the source element"),
      endId: z.string().describe("ID of the target element"),
      label: z.string().optional().describe("Label on the arrow"),
      strokeColor: z.string().optional().describe("Arrow color"),
      strokeStyle: strokeStyleEnum.describe("Arrow stroke style"),
      strokeWidth: z.number().optional().describe("Arrow stroke width"),
      startAnchor: z.tuple([z.number(), z.number()]).optional().describe("Anchor point on source element [x,y] normalized 0-1, e.g. [1,0.5]=right center, [0.5,0]=top center. Auto-calculated if omitted."),
      endAnchor: z.tuple([z.number(), z.number()]).optional().describe("Anchor point on target element [x,y] normalized 0-1, e.g. [0,0.5]=left center, [0.5,1]=bottom center. Auto-calculated if omitted."),
    },
    async (params) => {
      const data = await bridge.send({ type: "connect_elements", connection: params });
      return {
        content: [{ type: "text", text: JSON.stringify(data) }],
      };
    }
  );

  server.tool(
    "get_scene_summary",
    "Get a text summary of the Excalidraw canvas (element count, types, viewport info)",
    {},
    async () => {
      const data = await bridge.send({ type: "get_summary" });
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );

  server.tool(
    "save_scene",
    "Save the current canvas to an .excalidraw file",
    {
      filepath: z.string().describe("File path to save to (e.g. tmp/diagram.excalidraw)"),
    },
    async ({ filepath }) => {
      const scene = await bridge.send({ type: "export_scene" }) as { elements: unknown[] };
      const excalidrawFile = {
        type: "excalidraw",
        version: 2,
        source: "excalidraw-mcp",
        elements: scene.elements,
        appState: { viewBackgroundColor: "#ffffff" },
        files: {},
      };
      const resolved = path.resolve(filepath);
      fs.writeFileSync(resolved, JSON.stringify(excalidrawFile, null, 2));
      return {
        content: [{ type: "text", text: JSON.stringify({ saved: resolved, elements: scene.elements.length }) }],
      };
    }
  );

  server.tool(
    "load_scene",
    "Load an .excalidraw file onto the canvas (replaces current content)",
    {
      filepath: z.string().describe("File path to load from"),
    },
    async ({ filepath }) => {
      const resolved = path.resolve(filepath);
      const raw = fs.readFileSync(resolved, "utf-8");
      const file = JSON.parse(raw);
      const elements = file.elements ?? [];
      const data = await bridge.send({ type: "import_scene", elements });
      return {
        content: [{ type: "text", text: JSON.stringify(data) }],
      };
    }
  );

  server.tool(
    "export_png",
    "Export the current canvas as a PNG image",
    {
      filepath: z.string().describe("File path to save PNG to (e.g. tmp/diagram.png)"),
    },
    async ({ filepath }) => {
      const data = await bridge.send({ type: "export_png" }) as { png: string };
      const resolved = path.resolve(filepath);
      fs.writeFileSync(resolved, Buffer.from(data.png, "base64"));
      return {
        content: [{ type: "text", text: JSON.stringify({ exported: resolved }) }],
      };
    }
  );

  server.tool(
    "batch",
    "Execute multiple commands atomically. Each command is an object with a type field matching the other tool names.",
    {
      commands: z.array(z.record(z.unknown())).describe("Array of command objects, e.g. [{type: 'create_element', element: {...}}, {type: 'connect_elements', connection: {...}}]"),
    },
    async ({ commands }) => {
      const data = await bridge.send({ type: "batch", commands });
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    }
  );
}

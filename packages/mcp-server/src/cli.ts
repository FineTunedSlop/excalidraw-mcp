import fs from "node:fs";
import path from "node:path";
import { BridgeClient } from "./bridge-client.js";

const WS_URL = process.env.WS_URL ?? "ws://localhost:5173/ws";
const VALID_TYPES = ["rectangle", "ellipse", "diamond", "text", "arrow", "line", "frame"];

const USAGE = `Usage: npx tsx packages/mcp-server/src/cli.ts <command> [args...]

Commands:
  get-elements                          List all elements on canvas
  get-summary                           Get canvas summary
  create <type> <x> <y> [opts...]       Create element (type: ${VALID_TYPES.join("|")})
    Options: --id "custom-id" --width N --height N --text "..." --label "..." --name "..."
             --group "group-id" --stroke "#color" --bg "#color"
             --stroke-style solid|dashed|dotted --stroke-width N --roughness N
             --font-size N --font-family N --fill-style solid|hachure|cross-hatch --roundness N
  update <id> [opts...]                 Update element properties (same options as create)
  delete <elementId>                    Delete element by ID
  connect <startId> <endId> [opts...]   Connect two elements with an arrow
    Options: --label "..." --stroke "#color" --stroke-style ... --stroke-width N
  save <filepath>                       Save canvas to .excalidraw file
  load <filepath>                       Load .excalidraw file onto canvas
  export-png <filepath>                 Export canvas as PNG image
`;

const FLAG_DEFS: Record<string, "number" | "string"> = {
  id: "string",
  width: "number", height: "number", x: "number", y: "number",
  text: "string", label: "string", name: "string",
  group: "string",
  stroke: "string", bg: "string",
  "stroke-style": "string", "stroke-width": "number",
  roughness: "number", "font-size": "number", "font-family": "number",
  "fill-style": "string", roundness: "number",
};

const FLAG_MAPPING: Record<string, string> = {
  stroke: "strokeColor",
  bg: "backgroundColor",
  "stroke-style": "strokeStyle",
  "stroke-width": "strokeWidth",
  "font-size": "fontSize",
  "font-family": "fontFamily",
  "fill-style": "fillStyle",
  group: "groupIds",
};

// Flags where the CLI takes a single string but the API expects an array
const ARRAY_FLAGS = new Set(["groupIds"]);

function parseFlags(args: string[]): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (let i = 0; i < args.length; i += 2) {
    const raw = args[i]?.replace(/^--/, "");
    const val = args[i + 1];
    if (!raw || val === undefined) break;
    const key = FLAG_MAPPING[raw] ?? raw;
    const type = FLAG_DEFS[raw];
    if (ARRAY_FLAGS.has(key)) {
      result[key] = [val];
    } else if (type === "number") {
      result[key] = Number(val);
    } else {
      result[key] = val;
    }
  }
  return result;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.log(USAGE);
    process.exit(0);
  }

  const command = args[0];
  const bridge = new BridgeClient(WS_URL);
  await bridge.connect();

  try {
    let result: unknown;

    switch (command) {
      case "get-elements": {
        result = await bridge.send({ type: "get_elements" });
        break;
      }
      case "get-summary": {
        result = await bridge.send({ type: "get_summary" });
        break;
      }
      case "create": {
        const type = args[1];
        if (!type || !VALID_TYPES.includes(type)) {
          console.error(`Error: type must be one of: ${VALID_TYPES.join(", ")}`);
          process.exit(1);
        }
        const x = Number(args[2] ?? 100);
        const y = Number(args[3] ?? 100);
        const flags = parseFlags(args.slice(4));
        result = await bridge.send({ type: "create_element", element: { type, x, y, ...flags } });
        break;
      }
      case "update": {
        const id = args[1];
        if (!id) { console.error("Error: id required"); process.exit(1); }
        const flags = parseFlags(args.slice(2));
        result = await bridge.send({ type: "update_element", update: { id, ...flags } });
        break;
      }
      case "delete": {
        const elementId = args[1];
        if (!elementId) { console.error("Error: elementId required"); process.exit(1); }
        result = await bridge.send({ type: "delete_element", elementId });
        break;
      }
      case "connect": {
        const startId = args[1];
        const endId = args[2];
        if (!startId || !endId) { console.error("Error: startId and endId required"); process.exit(1); }
        const flags = parseFlags(args.slice(3));
        result = await bridge.send({ type: "connect_elements", connection: { startId, endId, ...flags } });
        break;
      }
      case "save": {
        const filepath = args[1];
        if (!filepath) { console.error("Error: filepath required"); process.exit(1); }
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
        result = { saved: resolved, elements: scene.elements.length };
        break;
      }
      case "load": {
        const filepath = args[1];
        if (!filepath) { console.error("Error: filepath required"); process.exit(1); }
        const resolved = path.resolve(filepath);
        const raw = fs.readFileSync(resolved, "utf-8");
        const file = JSON.parse(raw);
        const elements = file.elements ?? [];
        result = await bridge.send({ type: "import_scene", elements });
        break;
      }
      case "export-png": {
        const filepath = args[1];
        if (!filepath) { console.error("Error: filepath required"); process.exit(1); }
        const data = await bridge.send({ type: "export_png" }) as { png: string };
        const resolved = path.resolve(filepath);
        fs.writeFileSync(resolved, Buffer.from(data.png, "base64"));
        result = { exported: resolved };
        break;
      }
      default:
        console.error(`Unknown command: ${command}`);
        console.log(USAGE);
        process.exit(1);
    }

    console.log(JSON.stringify(result, null, 2));
  } finally {
    bridge.close();
  }
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});

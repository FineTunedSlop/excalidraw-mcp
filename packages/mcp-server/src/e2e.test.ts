import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { BridgeClient } from "./bridge-client.js";

/**
 * E2E tests for the excalidraw-mcp pipeline.
 *
 * Prerequisites:
 *   1. Vite dev server running: npm run dev -w packages/frontend
 *   2. Browser tab open at http://localhost:5173
 *
 * Run: npm run test:e2e -w packages/mcp-server
 */

const WS_URL = process.env.WS_URL ?? "ws://localhost:5173/ws";
const TMP_DIR = path.resolve("tmp");

let bridge: BridgeClient;

beforeAll(async () => {
  if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });
  bridge = new BridgeClient(WS_URL);
  await bridge.connect();
});

afterAll(() => {
  bridge.close();
});

// Clear canvas before each test
beforeEach(async () => {
  await bridge.send({ type: "import_scene", elements: [] });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type El = { id: string };
type Elements = Array<Record<string, unknown>>;

async function createElement(
  type: string,
  x: number,
  y: number,
  opts: Record<string, unknown> = {}
): Promise<string> {
  const res = (await bridge.send({
    type: "create_element",
    element: { type, x, y, ...opts },
  })) as El;
  return res.id;
}

async function getElements(): Promise<Elements> {
  return (await bridge.send({ type: "get_elements" })) as Elements;
}

// ---------------------------------------------------------------------------
// Basic CRUD
// ---------------------------------------------------------------------------
describe("Element CRUD", () => {
  it("creates a rectangle and retrieves it", async () => {
    const id = await createElement("rectangle", 100, 100, {
      id: "e2e-rect",
      width: 200,
      height: 100,
      label: "Test Box",
    });
    expect(id).toBe("e2e-rect");

    const elements = await getElements();
    const rect = elements.find((e) => e.id === "e2e-rect");
    expect(rect).toBeDefined();
    expect(rect!.type).toBe("rectangle");
    expect(rect!.label).toBe("Test Box");
    expect(rect!.x).toBe(100);
    expect(rect!.y).toBe(100);
  });

  it("updates an element", async () => {
    await createElement("rectangle", 0, 0, { id: "e2e-upd" });

    await bridge.send({
      type: "update_element",
      update: { id: "e2e-upd", x: 50, y: 60, strokeColor: "#ff0000" },
    });

    const elements = await getElements();
    const el = elements.find((e) => e.id === "e2e-upd");
    expect(el!.x).toBe(50);
    expect(el!.y).toBe(60);
    expect(el!.strokeColor).toBe("#ff0000");
  });

  it("deletes an element", async () => {
    await createElement("rectangle", 0, 0, { id: "e2e-del" });
    const before = await getElements();
    expect(before.some((e) => e.id === "e2e-del")).toBe(true);

    await bridge.send({ type: "delete_element", elementId: "e2e-del" });

    const after = await getElements();
    expect(after.some((e) => e.id === "e2e-del")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Element types
// ---------------------------------------------------------------------------
describe("Element types", () => {
  it("creates all shape types", async () => {
    const types = ["rectangle", "ellipse", "diamond", "text", "frame"];
    for (const t of types) {
      const id = await createElement(t, 0, 0, {
        id: `e2e-${t}`,
        ...(t === "text" ? { text: "hello" } : {}),
        ...(t === "frame" ? { name: "F1" } : {}),
      });
      expect(id).toBe(`e2e-${t}`);
    }

    const elements = await getElements();
    for (const t of types) {
      expect(elements.some((e) => e.id === `e2e-${t}`)).toBe(true);
    }
  });

  it("creates arrow with custom points", async () => {
    const id = await createElement("arrow", 0, 0, {
      id: "e2e-arrow",
      points: [[0, 0], [100, 50]],
    });
    expect(id).toBe("e2e-arrow");
  });

  it("creates line element", async () => {
    const id = await createElement("line", 0, 0, {
      id: "e2e-line",
      points: [[0, 0], [200, 0]],
    });
    expect(id).toBe("e2e-line");
  });
});

// ---------------------------------------------------------------------------
// connect_elements
// ---------------------------------------------------------------------------
describe("connect_elements", () => {
  it("connects two rectangles with an arrow", async () => {
    await createElement("rectangle", 100, 100, {
      id: "conn-a",
      width: 100,
      height: 50,
      label: "A",
    });
    await createElement("rectangle", 400, 100, {
      id: "conn-b",
      width: 100,
      height: 50,
      label: "B",
    });

    const res = (await bridge.send({
      type: "connect_elements",
      connection: { startId: "conn-a", endId: "conn-b" },
    })) as { arrowId: string };

    expect(res.arrowId).toBeTruthy();

    const elements = await getElements();
    const arrow = elements.find((e) => e.id === res.arrowId);
    expect(arrow).toBeDefined();
    expect(arrow!.type).toBe("arrow");
    expect((arrow as any).startBinding?.elementId).toBe("conn-a");
    expect((arrow as any).endBinding?.elementId).toBe("conn-b");

    // Verify shapes got boundElements updated
    const a = elements.find((e) => e.id === "conn-a");
    const b = elements.find((e) => e.id === "conn-b");
    expect((a as any).boundElements).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: res.arrowId, type: "arrow" })])
    );
    expect((b as any).boundElements).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: res.arrowId, type: "arrow" })])
    );
  });

  it("connects with label", async () => {
    await createElement("rectangle", 100, 300, { id: "lbl-a", width: 100, height: 50 });
    await createElement("rectangle", 400, 300, { id: "lbl-b", width: 100, height: 50 });

    const res = (await bridge.send({
      type: "connect_elements",
      connection: { startId: "lbl-a", endId: "lbl-b", label: "connects to" },
    })) as { arrowId: string };

    expect(res.arrowId).toBeTruthy();

    const elements = await getElements();
    const arrow = elements.find((e) => e.id === res.arrowId);
    expect(arrow).toBeDefined();
    // Arrow should have a bound text element
    expect((arrow as any).boundElements).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: "text" })])
    );
  });

  it("connects with explicit anchors", async () => {
    await createElement("rectangle", 100, 500, { id: "anc-a", width: 100, height: 50 });
    await createElement("rectangle", 100, 700, { id: "anc-b", width: 100, height: 50 });

    const res = (await bridge.send({
      type: "connect_elements",
      connection: {
        startId: "anc-a",
        endId: "anc-b",
        startAnchor: [0.5, 1],
        endAnchor: [0.5, 0],
      },
    })) as { arrowId: string };

    expect(res.arrowId).toBeTruthy();
  });

  it("fails for non-existent element", async () => {
    await createElement("rectangle", 0, 0, { id: "exists" });

    await expect(
      bridge.send({
        type: "connect_elements",
        connection: { startId: "exists", endId: "nope" },
      })
    ).rejects.toThrow(/not found/i);
  });
});

// ---------------------------------------------------------------------------
// Batch
// ---------------------------------------------------------------------------
describe("batch", () => {
  it("executes multiple commands atomically", async () => {
    const res = (await bridge.send({
      type: "batch",
      commands: [
        { type: "create_element", element: { type: "rectangle", x: 0, y: 0, id: "batch-1" } },
        { type: "create_element", element: { type: "ellipse", x: 300, y: 0, id: "batch-2" } },
        { type: "connect_elements", connection: { startId: "batch-1", endId: "batch-2" } },
      ],
    })) as unknown[];

    expect(res).toHaveLength(3);

    const elements = await getElements();
    expect(elements.some((e) => e.id === "batch-1")).toBe(true);
    expect(elements.some((e) => e.id === "batch-2")).toBe(true);
    // At least one arrow
    expect(elements.some((e) => e.type === "arrow")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// get_summary
// ---------------------------------------------------------------------------
describe("get_summary", () => {
  it("returns summary with correct counts", async () => {
    await createElement("rectangle", 0, 0, { id: "sum-r" });
    await createElement("ellipse", 200, 0, { id: "sum-e" });

    const summary = (await bridge.send({ type: "get_summary" })) as {
      totalElements: number;
      elementTypes: Record<string, number>;
    };

    expect(summary.totalElements).toBeGreaterThanOrEqual(2);
    expect(summary.elementTypes.rectangle).toBeGreaterThanOrEqual(1);
    expect(summary.elementTypes.ellipse).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// Save / Load scene
// ---------------------------------------------------------------------------
describe("save and load scene", () => {
  it("exports and re-imports scene", async () => {
    await createElement("rectangle", 100, 100, { id: "save-r", label: "Saved" });
    await createElement("ellipse", 300, 100, { id: "save-e" });

    const scene = (await bridge.send({ type: "export_scene" })) as {
      elements: unknown[];
    };
    expect(scene.elements.length).toBeGreaterThanOrEqual(2);

    // Clear and re-import
    await bridge.send({ type: "import_scene", elements: [] });
    const empty = await getElements();
    expect(empty).toHaveLength(0);

    await bridge.send({ type: "import_scene", elements: scene.elements });
    const restored = await getElements();
    expect(restored.some((e) => e.id === "save-r")).toBe(true);
    expect(restored.some((e) => e.id === "save-e")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// PNG Export
// ---------------------------------------------------------------------------
describe("export_png", () => {
  it("returns base64 PNG data", async () => {
    await createElement("rectangle", 100, 100, {
      id: "png-rect",
      width: 200,
      height: 100,
      label: "PNG Test",
    });

    const res = (await bridge.send({ type: "export_png" })) as { png: string };
    expect(res.png).toBeTruthy();
    expect(typeof res.png).toBe("string");

    // Verify it's valid base64 that decodes to a PNG
    const buf = Buffer.from(res.png, "base64");
    // PNG magic bytes: 89 50 4E 47
    expect(buf[0]).toBe(0x89);
    expect(buf[1]).toBe(0x50);
    expect(buf[2]).toBe(0x4e);
    expect(buf[3]).toBe(0x47);
  });
});

// ---------------------------------------------------------------------------
// Visual connect test with PNG export
// ---------------------------------------------------------------------------
describe("visual connect test", () => {
  it("creates a connected diagram and exports PNG", async () => {
    // Build a small flowchart: Start -> Process -> End
    await createElement("ellipse", 100, 100, {
      id: "vis-start",
      width: 120,
      height: 60,
      label: "Start",
      backgroundColor: "#d3f9d8",
    });
    await createElement("rectangle", 100, 250, {
      id: "vis-process",
      width: 120,
      height: 60,
      label: "Process",
      backgroundColor: "#d0ebff",
    });
    await createElement("ellipse", 100, 400, {
      id: "vis-end",
      width: 120,
      height: 60,
      label: "End",
      backgroundColor: "#ffe3e3",
    });

    // Connect them
    const conn1 = (await bridge.send({
      type: "connect_elements",
      connection: {
        startId: "vis-start",
        endId: "vis-process",
        label: "begin",
        startAnchor: [0.5, 1],
        endAnchor: [0.5, 0],
      },
    })) as { arrowId: string };

    const conn2 = (await bridge.send({
      type: "connect_elements",
      connection: {
        startId: "vis-process",
        endId: "vis-end",
        label: "done",
        startAnchor: [0.5, 1],
        endAnchor: [0.5, 0],
      },
    })) as { arrowId: string };

    expect(conn1.arrowId).toBeTruthy();
    expect(conn2.arrowId).toBeTruthy();

    // Verify all elements exist
    const elements = await getElements();
    expect(elements.some((e) => e.id === "vis-start")).toBe(true);
    expect(elements.some((e) => e.id === "vis-process")).toBe(true);
    expect(elements.some((e) => e.id === "vis-end")).toBe(true);

    // Verify arrows have correct bindings
    const arrow1 = elements.find((e) => e.id === conn1.arrowId);
    expect((arrow1 as any).startBinding?.elementId).toBe("vis-start");
    expect((arrow1 as any).endBinding?.elementId).toBe("vis-process");

    const arrow2 = elements.find((e) => e.id === conn2.arrowId);
    expect((arrow2 as any).startBinding?.elementId).toBe("vis-process");
    expect((arrow2 as any).endBinding?.elementId).toBe("vis-end");

    // Export PNG and save to tmp/
    const pngRes = (await bridge.send({ type: "export_png" })) as { png: string };
    const pngPath = path.join(TMP_DIR, "e2e-visual-connect.png");
    fs.writeFileSync(pngPath, Buffer.from(pngRes.png, "base64"));
    expect(fs.existsSync(pngPath)).toBe(true);

    // Verify PNG file size is reasonable (>1KB for a diagram with 3 shapes)
    const stats = fs.statSync(pngPath);
    expect(stats.size).toBeGreaterThan(1024);
  });
});

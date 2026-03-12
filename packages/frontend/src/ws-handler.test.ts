import { describe, it, expect } from "vitest";
import { vi } from "vitest";

// Mock @excalidraw/excalidraw before importing ws-handler
vi.mock("@excalidraw/excalidraw", () => ({ exportToBlob: vi.fn() }));

import {
  baseProps,
  resolveRoundness,
  createExcalidrawElement,
  autoAnchors,
  anchorToAbsolute,
  applyUpdate,
  simplifyElement,
} from "./ws-handler";

// ---------------------------------------------------------------------------
// baseProps
// ---------------------------------------------------------------------------
describe("baseProps", () => {
  it("applies defaults for minimal input", () => {
    const p = baseProps({ x: 10, y: 20 });
    expect(p.x).toBe(10);
    expect(p.y).toBe(20);
    expect(p.width).toBe(200);
    expect(p.height).toBe(100);
    expect(p.strokeColor).toBe("#1e1e1e");
    expect(p.backgroundColor).toBe("transparent");
    expect(p.fillStyle).toBe("solid");
    expect(p.strokeWidth).toBe(2);
    expect(p.roughness).toBe(1);
    expect(p.opacity).toBe(100);
    expect(p.groupIds).toEqual([]);
  });

  it("uses custom id when provided", () => {
    const p = baseProps({ id: "my-id", x: 0, y: 0 });
    expect(p.id).toBe("my-id");
  });

  it("generates id when not provided", () => {
    const p = baseProps({ x: 0, y: 0 });
    expect(p.id).toMatch(/^elem_\d+_\d+$/);
  });

  it("passes through groupIds", () => {
    const p = baseProps({ x: 0, y: 0, groupIds: ["g1", "g2"] });
    expect(p.groupIds).toEqual(["g1", "g2"]);
  });
});

// ---------------------------------------------------------------------------
// resolveRoundness
// ---------------------------------------------------------------------------
describe("resolveRoundness", () => {
  it("returns null for explicit null", () => {
    expect(resolveRoundness({ type: "rectangle", x: 0, y: 0, roundness: null })).toBeNull();
  });

  it("returns custom value when set", () => {
    expect(resolveRoundness({ type: "rectangle", x: 0, y: 0, roundness: 16 })).toEqual({
      type: 3,
      value: 16,
    });
  });

  it("defaults rectangle to type 3 / value 32", () => {
    expect(resolveRoundness({ type: "rectangle", x: 0, y: 0 })).toEqual({ type: 3, value: 32 });
  });

  it("defaults diamond to type 3 / value 32", () => {
    expect(resolveRoundness({ type: "diamond", x: 0, y: 0 })).toEqual({ type: 3, value: 32 });
  });

  it("defaults arrow to type 2", () => {
    expect(resolveRoundness({ type: "arrow", x: 0, y: 0 })).toEqual({ type: 2 });
  });

  it("defaults line to type 2", () => {
    expect(resolveRoundness({ type: "line", x: 0, y: 0 })).toEqual({ type: 2 });
  });

  it("returns null for ellipse (no default roundness)", () => {
    expect(resolveRoundness({ type: "ellipse", x: 0, y: 0 })).toBeNull();
  });

  it("returns null for text", () => {
    expect(resolveRoundness({ type: "text", x: 0, y: 0 })).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// createExcalidrawElement
// ---------------------------------------------------------------------------
describe("createExcalidrawElement", () => {
  it("creates a text element", () => {
    const el = createExcalidrawElement({ type: "text", x: 10, y: 20, text: "Hello" });
    expect(el).not.toBeInstanceOf(Array);
    const e = el as any;
    expect(e.type).toBe("text");
    expect(e.text).toBe("Hello");
    expect(e.originalText).toBe("Hello");
    expect(e.fontSize).toBe(20);
    expect(e.fontFamily).toBe(1);
    expect(e.textAlign).toBe("left");
    expect(e.containerId).toBeNull();
  });

  it("creates a rectangle without label", () => {
    const el = createExcalidrawElement({ type: "rectangle", x: 0, y: 0, width: 100, height: 50 });
    expect(el).not.toBeInstanceOf(Array);
    const e = el as any;
    expect(e.type).toBe("rectangle");
    expect(e.width).toBe(100);
    expect(e.height).toBe(50);
    expect(e.roundness).toEqual({ type: 3, value: 32 });
  });

  it("creates a rectangle with label (returns array)", () => {
    const result = createExcalidrawElement({
      type: "rectangle",
      x: 100,
      y: 200,
      label: "My Box",
    });
    expect(result).toBeInstanceOf(Array);
    const [shape, text] = result as any[];
    expect(shape.type).toBe("rectangle");
    expect(shape.boundElements).toHaveLength(1);
    expect(shape.boundElements[0].type).toBe("text");
    expect(text.type).toBe("text");
    expect(text.text).toBe("My Box");
    expect(text.containerId).toBe(shape.id);
    expect(text.textAlign).toBe("center");
    expect(text.verticalAlign).toBe("middle");
  });

  it("creates an ellipse", () => {
    const el = createExcalidrawElement({ type: "ellipse", x: 0, y: 0 }) as any;
    expect(el.type).toBe("ellipse");
    expect(el.roundness).toBeNull();
  });

  it("creates a diamond", () => {
    const el = createExcalidrawElement({ type: "diamond", x: 0, y: 0 }) as any;
    expect(el.type).toBe("diamond");
    expect(el.roundness).toEqual({ type: 3, value: 32 });
  });

  it("creates an arrow with default points", () => {
    const el = createExcalidrawElement({ type: "arrow", x: 0, y: 0, width: 300 }) as any;
    expect(el.type).toBe("arrow");
    expect(el.points).toEqual([[0, 0], [300, 0]]);
    expect(el.endArrowhead).toBe("arrow");
    expect(el.startArrowhead).toBeNull();
  });

  it("creates a line", () => {
    const el = createExcalidrawElement({
      type: "line",
      x: 0,
      y: 0,
      points: [[0, 0], [100, 50]],
    }) as any;
    expect(el.type).toBe("line");
    expect(el.points).toEqual([[0, 0], [100, 50]]);
    expect(el.endArrowhead).toBeNull();
  });

  it("creates a frame with name", () => {
    const el = createExcalidrawElement({ type: "frame", x: 0, y: 0, name: "My Frame" }) as any;
    expect(el.type).toBe("frame");
    expect(el.name).toBe("My Frame");
  });

  it("uses custom id", () => {
    const el = createExcalidrawElement({ type: "rectangle", id: "custom-id", x: 0, y: 0 }) as any;
    expect(el.id).toBe("custom-id");
  });

  it("applies style properties", () => {
    const el = createExcalidrawElement({
      type: "rectangle",
      x: 0,
      y: 0,
      strokeColor: "#ff0000",
      backgroundColor: "#00ff00",
      strokeStyle: "dashed",
      strokeWidth: 3,
      roughness: 0,
      fillStyle: "hachure",
    }) as any;
    expect(el.strokeColor).toBe("#ff0000");
    expect(el.backgroundColor).toBe("#00ff00");
    expect(el.strokeStyle).toBe("dashed");
    expect(el.strokeWidth).toBe(3);
    expect(el.roughness).toBe(0);
    expect(el.fillStyle).toBe("hachure");
  });
});

// ---------------------------------------------------------------------------
// autoAnchors
// ---------------------------------------------------------------------------
describe("autoAnchors", () => {
  const rect = (x: number, y: number, w = 100, h = 50) => ({ x, y, width: w, height: h });

  it("horizontal: start right of end → right-to-left", () => {
    const [start, end] = autoAnchors(rect(0, 0), rect(200, 0));
    expect(start).toEqual([1, 0.5]);
    expect(end).toEqual([0, 0.5]);
  });

  it("horizontal: start left of end → left-to-right", () => {
    const [start, end] = autoAnchors(rect(300, 0), rect(0, 0));
    expect(start).toEqual([0, 0.5]);
    expect(end).toEqual([1, 0.5]);
  });

  it("vertical: start above end → bottom-to-top", () => {
    const [start, end] = autoAnchors(rect(0, 0), rect(0, 200));
    expect(start).toEqual([0.5, 1]);
    expect(end).toEqual([0.5, 0]);
  });

  it("vertical: start below end → top-to-bottom", () => {
    const [start, end] = autoAnchors(rect(0, 300), rect(0, 0));
    expect(start).toEqual([0.5, 0]);
    expect(end).toEqual([0.5, 1]);
  });

  it("diagonal with larger vertical gap → vertical anchors", () => {
    // Shapes offset diagonally but with bigger vertical gap
    const [start, end] = autoAnchors(rect(0, 0, 100, 50), rect(110, 120, 100, 50));
    // vGap = 120 - 50 = 70, hGap = 110 - 100 = 10 → vertical wins
    expect(start).toEqual([0.5, 1]);
    expect(end).toEqual([0.5, 0]);
  });

  it("diagonal with larger horizontal gap → horizontal anchors", () => {
    const [start, end] = autoAnchors(rect(0, 0, 100, 50), rect(250, 30, 100, 50));
    // hGap = 250 - 100 = 150, vGap = 30 - 50 = -20 → horizontal wins
    expect(start).toEqual([1, 0.5]);
    expect(end).toEqual([0, 0.5]);
  });

  it("fan-out: hub above and slightly left of target → vertical", () => {
    // Simulates tools_hub → tools_read case
    const hub = rect(560, 580, 100, 50);
    const target = rect(420, 670, 160, 55);
    const [start, end] = autoAnchors(hub, target);
    // vGap = 670 - 630 = 40, hGap = 420 - 660 = -240 (overlap) → vertical wins
    expect(start).toEqual([0.5, 1]);
    expect(end).toEqual([0.5, 0]);
  });
});

// ---------------------------------------------------------------------------
// anchorToAbsolute
// ---------------------------------------------------------------------------
describe("anchorToAbsolute", () => {
  describe("rectangle", () => {
    const rect = { x: 100, y: 100, width: 200, height: 100, type: "rectangle" };

    it("[1, 0.5] → right center", () => {
      const [x, y] = anchorToAbsolute(rect, [1, 0.5]);
      expect(x).toBe(300); // 100 + 200
      expect(y).toBe(150); // 100 + 50
    });

    it("[0, 0.5] → left center", () => {
      const [x, y] = anchorToAbsolute(rect, [0, 0.5]);
      expect(x).toBe(100);
      expect(y).toBe(150);
    });

    it("[0.5, 0] → top center", () => {
      const [x, y] = anchorToAbsolute(rect, [0.5, 0]);
      expect(x).toBe(200); // 100 + 100
      expect(y).toBe(100);
    });

    it("[0.5, 1] → bottom center", () => {
      const [x, y] = anchorToAbsolute(rect, [0.5, 1]);
      expect(x).toBe(200);
      expect(y).toBe(200); // 100 + 100
    });

    it("[1, 0] → top-right corner", () => {
      const [x, y] = anchorToAbsolute(rect, [1, 0]);
      expect(x).toBe(300);
      expect(y).toBe(100);
    });
  });

  describe("ellipse", () => {
    const ellipse = { x: 0, y: 0, width: 200, height: 100, type: "ellipse" };
    const cx = 100, cy = 50;

    it("[1, 0.5] → right edge", () => {
      const [x, y] = anchorToAbsolute(ellipse, [1, 0.5]);
      expect(x).toBeCloseTo(200); // cx + rx
      expect(y).toBeCloseTo(50);  // cy
    });

    it("[0, 0.5] → left edge", () => {
      const [x, y] = anchorToAbsolute(ellipse, [0, 0.5]);
      expect(x).toBeCloseTo(0);   // cx - rx
      expect(y).toBeCloseTo(50);
    });

    it("[0.5, 0] → top edge", () => {
      const [x, y] = anchorToAbsolute(ellipse, [0.5, 0]);
      expect(x).toBeCloseTo(100); // cx
      expect(y).toBeCloseTo(0);   // cy - ry
    });

    it("point lies on ellipse boundary", () => {
      // For arbitrary anchor, verify the point satisfies the ellipse equation
      const [x, y] = anchorToAbsolute(ellipse, [0.75, 0.25]);
      const rx = 100, ry = 50;
      const normalized = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      expect(normalized).toBeCloseTo(1, 5);
    });
  });

  describe("diamond", () => {
    const diamond = { x: 0, y: 0, width: 200, height: 100, type: "diamond" };
    const cx = 100, cy = 50;

    it("[1, 0.5] → right vertex", () => {
      const [x, y] = anchorToAbsolute(diamond, [1, 0.5]);
      expect(x).toBeCloseTo(200); // cx + hw
      expect(y).toBeCloseTo(50);  // cy
    });

    it("[0.5, 0] → top vertex", () => {
      const [x, y] = anchorToAbsolute(diamond, [0.5, 0]);
      expect(x).toBeCloseTo(100); // cx
      expect(y).toBeCloseTo(0);   // cy - hh
    });

    it("point lies on diamond boundary", () => {
      // Diamond: |x/hw| + |y/hh| = 1
      const [x, y] = anchorToAbsolute(diamond, [0.75, 0.25]);
      const hw = 100, hh = 50;
      const normalized = Math.abs((x - cx) / hw) + Math.abs((y - cy) / hh);
      expect(normalized).toBeCloseTo(1, 5);
    });
  });
});

// ---------------------------------------------------------------------------
// applyUpdate
// ---------------------------------------------------------------------------
describe("applyUpdate", () => {
  const base = {
    id: "el1",
    type: "rectangle",
    x: 10,
    y: 20,
    width: 100,
    height: 50,
    strokeColor: "#000",
    version: 1,
  };

  it("updates position", () => {
    const result = applyUpdate(base, { id: "el1", x: 50, y: 60 });
    expect(result.x).toBe(50);
    expect(result.y).toBe(60);
    expect(result.width).toBe(100); // unchanged
  });

  it("updates size", () => {
    const result = applyUpdate(base, { id: "el1", width: 200, height: 100 });
    expect(result.width).toBe(200);
    expect(result.height).toBe(100);
  });

  it("updates style properties", () => {
    const result = applyUpdate(base, {
      id: "el1",
      strokeColor: "#ff0000",
      backgroundColor: "#00ff00",
      strokeStyle: "dashed",
      strokeWidth: 3,
      roughness: 0,
      fillStyle: "hachure",
    });
    expect(result.strokeColor).toBe("#ff0000");
    expect(result.backgroundColor).toBe("#00ff00");
    expect(result.strokeStyle).toBe("dashed");
    expect(result.strokeWidth).toBe(3);
    expect(result.roughness).toBe(0);
    expect(result.fillStyle).toBe("hachure");
  });

  it("updates text for text elements", () => {
    const textEl = { ...base, type: "text", text: "old", originalText: "old" };
    const result = applyUpdate(textEl, { id: "el1", text: "new" });
    expect(result.text).toBe("new");
    expect(result.originalText).toBe("new");
  });

  it("does not update text for non-text elements", () => {
    const result = applyUpdate(base, { id: "el1", text: "should not apply" } as any);
    expect(result.text).toBeUndefined();
  });

  it("sets _pendingLabel for shapes", () => {
    const result = applyUpdate(base, { id: "el1", label: "New Label" });
    expect(result._pendingLabel).toBe("New Label");
  });

  it("increments version", () => {
    const result = applyUpdate(base, { id: "el1", x: 0 });
    expect(result.version).toBe(2);
  });

  it("does not mutate original", () => {
    applyUpdate(base, { id: "el1", x: 999 });
    expect(base.x).toBe(10);
  });
});

// ---------------------------------------------------------------------------
// simplifyElement
// ---------------------------------------------------------------------------
describe("simplifyElement", () => {
  it("includes core properties", () => {
    const el = {
      id: "el1",
      type: "rectangle",
      x: 10.7,
      y: 20.3,
      width: 100.9,
      height: 50.1,
      strokeColor: "#000",
      backgroundColor: "transparent",
    };
    const s = simplifyElement(el);
    expect(s.id).toBe("el1");
    expect(s.type).toBe("rectangle");
    expect(s.x).toBe(11);    // rounded
    expect(s.y).toBe(20);    // rounded
    expect(s.width).toBe(101); // rounded
    expect(s.height).toBe(50); // rounded
  });

  it("includes text when present", () => {
    const s = simplifyElement({ id: "t", type: "text", x: 0, y: 0, width: 100, height: 20, strokeColor: "#000", backgroundColor: "transparent", text: "Hello" });
    expect(s.text).toBe("Hello");
  });

  it("omits text when absent", () => {
    const s = simplifyElement({ id: "r", type: "rectangle", x: 0, y: 0, width: 100, height: 50, strokeColor: "#000", backgroundColor: "transparent" });
    expect(s.text).toBeUndefined();
  });

  it("includes non-default strokeStyle", () => {
    const s = simplifyElement({ id: "r", type: "rectangle", x: 0, y: 0, width: 100, height: 50, strokeColor: "#000", backgroundColor: "transparent", strokeStyle: "dashed" });
    expect(s.strokeStyle).toBe("dashed");
  });

  it("omits default strokeStyle", () => {
    const s = simplifyElement({ id: "r", type: "rectangle", x: 0, y: 0, width: 100, height: 50, strokeColor: "#000", backgroundColor: "transparent", strokeStyle: "solid" });
    expect(s.strokeStyle).toBeUndefined();
  });

  it("includes groupIds when present", () => {
    const s = simplifyElement({ id: "r", type: "rectangle", x: 0, y: 0, width: 100, height: 50, strokeColor: "#000", backgroundColor: "transparent", groupIds: ["g1"] });
    expect(s.groupIds).toEqual(["g1"]);
  });

  it("includes bindings for arrows", () => {
    const s = simplifyElement({
      id: "a",
      type: "arrow",
      x: 0,
      y: 0,
      width: 100,
      height: 0,
      strokeColor: "#000",
      backgroundColor: "transparent",
      startBinding: { elementId: "el1", focus: 0, gap: 1 },
      endBinding: { elementId: "el2", focus: 0, gap: 1 },
    });
    expect(s.startBinding).toEqual({ elementId: "el1" });
    expect(s.endBinding).toEqual({ elementId: "el2" });
  });

  it("includes boundElements when present", () => {
    const s = simplifyElement({
      id: "r",
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      strokeColor: "#000",
      backgroundColor: "transparent",
      boundElements: [{ id: "t1", type: "text" }, { id: "a1", type: "arrow" }],
    });
    expect(s.boundElements).toEqual([{ id: "t1", type: "text" }, { id: "a1", type: "arrow" }]);
  });
});

import { exportToBlob } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type {
  CommandMessage,
  DistributiveOmit,
  SimplifiedElement,
  SceneSummary,
  ElementParams,
  UpdateElementParams,
  ConnectParams,
} from "@excalidraw-mcp/shared";

let idCounter = 0;

function generateId(): string {
  return `elem_${Date.now()}_${idCounter++}`;
}

export function baseProps(params: Partial<ElementParams>) {
  return {
    id: params.id ?? generateId(),
    x: params.x ?? 0,
    y: params.y ?? 0,
    width: params.width ?? 200,
    height: params.height ?? 100,
    strokeColor: params.strokeColor ?? "#1e1e1e",
    backgroundColor: params.backgroundColor ?? "transparent",
    fillStyle: (params.fillStyle ?? "solid") as string,
    strokeWidth: params.strokeWidth ?? 2,
    strokeStyle: (params.strokeStyle ?? "solid") as string,
    roughness: params.roughness ?? 1,
    opacity: 100,
    angle: 0,
    groupIds: params.groupIds ?? [],
    boundElements: null,
    locked: false,
    isDeleted: false,
    version: 1,
    versionNonce: Math.floor(Math.random() * 1e9),
    seed: Math.floor(Math.random() * 1e9),
    updated: Date.now(),
    link: null,
  };
}

export function resolveRoundness(params: ElementParams): { type: number; value?: number } | null {
  if (params.roundness === null) return null;
  if (params.roundness != null) return { type: 3, value: params.roundness };
  // defaults per type
  if (params.type === "rectangle" || params.type === "diamond") return { type: 3, value: 32 };
  if (params.type === "arrow" || params.type === "line") return { type: 2 };
  return null;
}

const SHAPE_TYPES = new Set(["rectangle", "ellipse", "diamond"]);

export function createExcalidrawElement(params: ElementParams) {
  const base = baseProps(params);

  if (params.type === "text") {
    return {
      ...base,
      type: "text" as const,
      text: params.text ?? "",
      fontSize: params.fontSize ?? 20,
      fontFamily: params.fontFamily ?? 1,
      textAlign: "left" as const,
      verticalAlign: "top" as const,
      originalText: params.text ?? "",
      autoResize: true,
      lineHeight: 1.25,
      containerId: null,
    };
  }

  if (params.type === "line") {
    return {
      ...base,
      type: "line" as const,
      points: params.points ?? [[0, 0], [params.width ?? 200, params.height ?? 0]],
      lastCommittedPoint: null,
      startBinding: null,
      endBinding: null,
      startArrowhead: null,
      endArrowhead: null,
      roundness: resolveRoundness(params),
    };
  }

  if (params.type === "arrow") {
    return {
      ...base,
      type: "arrow" as const,
      points: params.points ?? [[0, 0], [params.width ?? 200, params.height ?? 0]],
      lastCommittedPoint: null,
      startBinding: null,
      endBinding: null,
      startArrowhead: null,
      endArrowhead: "arrow" as const,
      roundness: resolveRoundness(params),
    };
  }

  if (params.type === "frame") {
    return {
      ...base,
      type: "frame" as const,
      name: params.name ?? null,
      roundness: null,
    };
  }

  // rectangle, ellipse, diamond
  const el: any = {
    ...base,
    type: params.type,
    roundness: resolveRoundness(params),
  };

  // label: create bound text element
  if (params.label) {
    const textId = generateId();
    el.boundElements = [{ id: textId, type: "text" }];
    const textEl = {
      ...baseProps({ strokeColor: params.strokeColor }),
      id: textId,
      type: "text" as const,
      text: params.label,
      fontSize: params.fontSize ?? 20,
      fontFamily: params.fontFamily ?? 1,
      textAlign: "center" as const,
      verticalAlign: "middle" as const,
      originalText: params.label,
      autoResize: true,
      lineHeight: 1.25,
      containerId: el.id,
      width: el.width,
      height: 25,
      x: el.x,
      y: el.y + el.height / 2 - 12.5,
    };
    return [el, textEl];
  }

  return el;
}

/**
 * Auto-calculate anchor points based on relative position of two shapes.
 * Returns [startAnchor, endAnchor] as normalized [x,y] coordinates (0-1).
 */
export function autoAnchors(
  startEl: { x: number; y: number; width: number; height: number },
  endEl: { x: number; y: number; width: number; height: number }
): [[number, number], [number, number]] {
  const scx = startEl.x + startEl.width / 2;
  const scy = startEl.y + startEl.height / 2;
  const ecx = endEl.x + endEl.width / 2;
  const ecy = endEl.y + endEl.height / 2;
  // Calculate gaps between shape edges (negative = overlap)
  const gapRight = endEl.x - (startEl.x + startEl.width);   // start right → end left
  const gapLeft = startEl.x - (endEl.x + endEl.width);      // start left → end right
  const gapDown = endEl.y - (startEl.y + startEl.height);    // start bottom → end top
  const gapUp = startEl.y - (endEl.y + endEl.height);        // start top → end bottom
  const hGap = Math.max(gapRight, gapLeft);
  const vGap = Math.max(gapDown, gapUp);

  // Prefer the axis with the larger gap between edges
  if (hGap > vGap) {
    if (gapRight >= gapLeft) return [[1, 0.5], [0, 0.5]];
    return [[0, 0.5], [1, 0.5]];
  } else {
    if (gapDown >= gapUp) return [[0.5, 1], [0.5, 0]];
    return [[0.5, 0], [0.5, 1]];
  }
}

/**
 * Convert a normalized anchor [x, y] (0-1) to an absolute position on the element's edge.
 * For rectangles/frames: interpolates along the perimeter.
 * For ellipses: uses the angle to find the edge point.
 * For diamonds: uses the diamond perimeter.
 */
export function anchorToAbsolute(
  el: { x: number; y: number; width: number; height: number; type?: string },
  anchor: [number, number]
): [number, number] {
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;
  // Direction from center to anchor point
  const ax = (anchor[0] - 0.5) * el.width;
  const ay = (anchor[1] - 0.5) * el.height;

  if (el.type === "ellipse") {
    const angle = Math.atan2(ay, ax);
    const rx = el.width / 2;
    const ry = el.height / 2;
    return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)];
  }

  if (el.type === "diamond") {
    // Diamond edges: the point where a ray from center hits the diamond perimeter
    const hw = el.width / 2;
    const hh = el.height / 2;
    if (ax === 0 && ay === 0) return [cx, cy - hh]; // default: top
    const angle = Math.atan2(ay, ax);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // Diamond perimeter: |x/hw| + |y/hh| = 1
    const scale = 1 / (Math.abs(cos) / hw + Math.abs(sin) / hh);
    return [cx + cos * scale, cy + sin * scale];
  }

  // Rectangle/frame: clamp to edge
  if (ax === 0 && ay === 0) return [cx, el.y]; // default: top center
  const hw = el.width / 2;
  const hh = el.height / 2;
  // Scale factor to reach the rectangle edge
  const scaleX = ax !== 0 ? hw / Math.abs(ax) : Infinity;
  const scaleY = ay !== 0 ? hh / Math.abs(ay) : Infinity;
  const scale = Math.min(scaleX, scaleY);
  return [cx + ax * scale, cy + ay * scale];
}

function createArrowBetween(
  api: ExcalidrawImperativeAPI,
  conn: ConnectParams
): any[] {
  const elements = api.getSceneElements();
  const startEl = elements.find((e: any) => e.id === conn.startId && !e.isDeleted);
  const endEl = elements.find((e: any) => e.id === conn.endId && !e.isDeleted);
  if (!startEl || !endEl) {
    throw new Error(`Element not found: ${!startEl ? conn.startId : conn.endId}`);
  }

  // Determine anchor points
  const [autoStart, autoEnd] = autoAnchors(startEl as any, endEl as any);
  const startAnchor = conn.startAnchor ?? autoStart;
  const endAnchor = conn.endAnchor ?? autoEnd;

  // Calculate absolute edge positions
  const [sx, sy] = anchorToAbsolute(startEl as any, startAnchor);
  const [ex, ey] = anchorToAbsolute(endEl as any, endAnchor);

  const arrowId = generateId();
  const arrow: any = {
    ...baseProps({ x: sx, y: sy, strokeColor: conn.strokeColor, strokeStyle: conn.strokeStyle, strokeWidth: conn.strokeWidth }),
    id: arrowId,
    type: "arrow",
    width: ex - sx,
    height: ey - sy,
    points: [[0, 0], [ex - sx, ey - sy]],
    lastCommittedPoint: null,
    startBinding: { elementId: conn.startId, focus: 0, gap: 1, fixedPoint: startAnchor },
    endBinding: { elementId: conn.endId, focus: 0, gap: 1, fixedPoint: endAnchor },
    startArrowhead: null,
    endArrowhead: "arrow",
    roundness: { type: 2 },
  };

  const updatedElements: any[] = [];
  for (const el of elements) {
    if (el.id === conn.startId || el.id === conn.endId) {
      const existing = (el as any).boundElements ?? [];
      updatedElements.push({
        ...el,
        boundElements: [...existing, { id: arrowId, type: "arrow" }],
      });
    } else {
      updatedElements.push(el);
    }
  }

  const result: any[] = [arrow];

  if (conn.label) {
    const labelId = generateId();
    const labelEl = {
      ...baseProps({ x: sx + (ex - sx) / 2 - 30, y: sy + (ey - sy) / 2 - 12 }),
      id: labelId,
      type: "text" as const,
      text: conn.label,
      fontSize: 16,
      fontFamily: 1,
      textAlign: "center" as const,
      verticalAlign: "middle" as const,
      originalText: conn.label,
      autoResize: true,
      lineHeight: 1.25,
      containerId: arrowId,
      width: 60,
      height: 20,
    };
    arrow.boundElements = [{ id: labelId, type: "text" }];
    result.push(labelEl);
  }

  return [...updatedElements, ...result];
}

export function applyUpdate(el: any, update: UpdateElementParams): any {
  const updated: any = { ...el, version: el.version + 1, updated: Date.now() };
  if (update.x != null) updated.x = update.x;
  if (update.y != null) updated.y = update.y;
  if (update.width != null) updated.width = update.width;
  if (update.height != null) updated.height = update.height;
  if (update.strokeColor != null) updated.strokeColor = update.strokeColor;
  if (update.backgroundColor != null) updated.backgroundColor = update.backgroundColor;
  if (update.strokeStyle != null) updated.strokeStyle = update.strokeStyle;
  if (update.strokeWidth != null) updated.strokeWidth = update.strokeWidth;
  if (update.roughness != null) updated.roughness = update.roughness;
  if (update.fillStyle != null) updated.fillStyle = update.fillStyle;
  if (update.points != null) updated.points = update.points;
  if (update.name != null) updated.name = update.name;
  if (update.groupIds != null) updated.groupIds = update.groupIds;

  // Update text content (for text elements)
  if (update.text != null && el.type === "text") {
    updated.text = update.text;
    updated.originalText = update.text;
  }
  if (update.fontSize != null && el.type === "text") updated.fontSize = update.fontSize;
  if (update.fontFamily != null && el.type === "text") updated.fontFamily = update.fontFamily;

  // Update label (bound text) for shapes
  if (update.label != null && el.type !== "text") {
    updated._pendingLabel = update.label;
  }

  return updated;
}

export function simplifyElement(el: any): SimplifiedElement {
  const result: SimplifiedElement = {
    id: el.id,
    type: el.type,
    x: Math.round(el.x),
    y: Math.round(el.y),
    width: Math.round(el.width),
    height: Math.round(el.height),
    strokeColor: el.strokeColor,
    backgroundColor: el.backgroundColor,
  };
  if (el.text != null) result.text = el.text;
  if (el.strokeStyle && el.strokeStyle !== "solid") result.strokeStyle = el.strokeStyle;
  if (el.strokeWidth && el.strokeWidth !== 2) result.strokeWidth = el.strokeWidth;
  if (el.roughness != null && el.roughness !== 1) result.roughness = el.roughness;
  if (el.fillStyle && el.fillStyle !== "solid") result.fillStyle = el.fillStyle;
  if (el.fontSize) result.fontSize = el.fontSize;
  if (el.fontFamily) result.fontFamily = el.fontFamily;
  if (el.points) result.points = el.points;
  if (el.name != null) result.name = el.name;
  if (el.groupIds?.length) result.groupIds = el.groupIds;
  if (el.boundElements?.length) {
    result.boundElements = el.boundElements.map((b: any) => ({ id: b.id, type: b.type }));
  }
  if (el.startBinding) result.startBinding = { elementId: el.startBinding.elementId };
  if (el.endBinding) result.endBinding = { elementId: el.endBinding.elementId };
  return result;
}

function getSummary(api: ExcalidrawImperativeAPI): SceneSummary {
  const elements = api.getSceneElements().filter((e: any) => !e.isDeleted);
  const types: Record<string, number> = {};
  for (const el of elements) {
    types[el.type] = (types[el.type] || 0) + 1;
  }
  const appState = api.getAppState();
  return {
    totalElements: elements.length,
    elementTypes: types,
    viewportWidth: appState.width,
    viewportHeight: appState.height,
  };
}

async function handleCommand(api: ExcalidrawImperativeAPI, msg: DistributiveOmit<CommandMessage, "requestId"> & { requestId?: string }): Promise<unknown> {
  switch (msg.type) {
    case "get_elements": {
      const elements = api.getSceneElements().filter((e: any) => !e.isDeleted);
      const elementMap = new Map(elements.map((e: any) => [e.id, e]));
      return elements
        .filter((e: any) => !e.containerId)
        .map((el: any) => {
          const simplified = simplifyElement(el);
          const boundText = el.boundElements?.find((b: any) => b.type === "text");
          if (boundText) {
            const textEl = elementMap.get(boundText.id) as any;
            if (textEl) simplified.label = textEl.text;
          }
          return simplified;
        });
    }
    case "create_element": {
      const result = createExcalidrawElement(msg.element);
      const existing = api.getSceneElements();
      if (Array.isArray(result)) {
        api.updateScene({ elements: [...existing, ...result.map((e) => e as any)] });
        return { id: result[0].id };
      } else {
        api.updateScene({ elements: [...existing, result as any] });
        return { id: result.id };
      }
    }
    case "update_element": {
      const elements = api.getSceneElements();
      const target = elements.find((e: any) => e.id === msg.update.id && !e.isDeleted);
      if (!target) throw new Error(`Element ${msg.update.id} not found`);

      const updated = applyUpdate(target, msg.update);
      let newElements = elements.map((e: any) => e.id === msg.update.id ? updated : e);

      if (msg.update.label != null && updated._pendingLabel) {
        const boundText = (target as any).boundElements?.find((b: any) => b.type === "text");
        if (boundText) {
          newElements = newElements.map((e: any) => {
            if (e.id === boundText.id) {
              return { ...e, text: msg.update.label, originalText: msg.update.label, version: e.version + 1, updated: Date.now() };
            }
            return e;
          });
        }
        delete updated._pendingLabel;
      }

      api.updateScene({ elements: newElements });
      return { updated: msg.update.id };
    }
    case "delete_element": {
      const before = api.getSceneElements();
      const target = before.find((e: any) => e.id === msg.elementId);
      if (!target) throw new Error(`Element ${msg.elementId} not found`);

      const idsToDelete = new Set([msg.elementId]);
      if ((target as any).boundElements) {
        for (const b of (target as any).boundElements) {
          if (b.type === "text") idsToDelete.add(b.id);
        }
      }
      const after = before.filter((e: any) => !idsToDelete.has(e.id));
      api.updateScene({ elements: after });
      return { deleted: msg.elementId };
    }
    case "connect_elements": {
      const allElements = createArrowBetween(api, msg.connection);
      api.updateScene({ elements: allElements });
      return { arrowId: allElements[allElements.length - (msg.connection.label ? 2 : 1)].id };
    }
    case "get_summary": {
      return getSummary(api);
    }
    case "export_scene": {
      const elements = api.getSceneElements().filter((e: any) => !e.isDeleted);
      return { elements };
    }
    case "import_scene": {
      api.updateScene({ elements: msg.elements as any[] });
      localStorage.setItem("excalidraw-mcp-scene", JSON.stringify(msg.elements));
      return { imported: (msg.elements as any[]).length };
    }
    case "export_png": {
      const elements = api.getSceneElements().filter((e: any) => !e.isDeleted);
      const blob = await exportToBlob({
        elements,
        appState: { ...api.getAppState(), exportWithDarkMode: false },
        files: api.getFiles(),
      });
      const buffer = await blob.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), "")
      );
      return { png: base64 };
    }
    case "batch": {
      const results: unknown[] = [];
      for (const cmd of msg.commands) {
        results.push(await handleCommand(api, cmd));
      }
      return results;
    }
    default:
      throw new Error(`Unknown message type: ${(msg as any).type}`);
  }
}

// Module-level state survives HMR if we store on window
declare global {
  interface Window {
    __excalidrawWs?: WebSocket;
    __excalidrawApi?: ExcalidrawImperativeAPI;
  }
}

function connectWs(api: ExcalidrawImperativeAPI) {
  // Close previous connection (HMR or reconnect)
  if (window.__excalidrawWs) {
    window.__excalidrawWs.onclose = null;
    window.__excalidrawWs.close();
  }

  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
  window.__excalidrawWs = ws;
  window.__excalidrawApi = api;

  ws.onopen = () => {
    console.log("[ws-handler] connected");
    ws.send(JSON.stringify({ type: "register", role: "browser" }));
  };

  ws.onmessage = async (event) => {
    // Always use the latest API ref (survives HMR)
    const currentApi = window.__excalidrawApi ?? api;
    let msg: CommandMessage;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }

    try {
      const data = await handleCommand(currentApi, msg);
      ws.send(JSON.stringify({ type: "response", requestId: msg.requestId, data }));
    } catch (err: any) {
      ws.send(JSON.stringify({
        type: "error",
        requestId: msg.requestId,
        message: err.message ?? String(err),
      }));
    }
  };

  ws.onclose = () => {
    console.log("[ws-handler] disconnected, reconnecting...");
    setTimeout(() => connectWs(window.__excalidrawApi ?? api), 2000);
  };
  ws.onerror = (e) => console.error("[ws-handler] error", e);
}

export function setupWsHandler(api: ExcalidrawImperativeAPI) {
  window.__excalidrawApi = api;
  // Only connect if no existing open connection (prevents duplicate on HMR)
  if (!window.__excalidrawWs || window.__excalidrawWs.readyState !== WebSocket.OPEN) {
    connectWs(api);
  }
}

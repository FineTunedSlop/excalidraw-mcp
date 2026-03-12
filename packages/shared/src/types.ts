export interface SimplifiedElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  label?: string;
  strokeColor: string;
  backgroundColor: string;
  strokeStyle?: string;
  strokeWidth?: number;
  roughness?: number;
  fillStyle?: string;
  fontSize?: number;
  fontFamily?: number;
  points?: [number, number][];
  name?: string;
  groupIds?: string[];
  boundElements?: { id: string; type: string }[];
  startBinding?: { elementId: string };
  endBinding?: { elementId: string };
}

export type ElementType = "rectangle" | "ellipse" | "diamond" | "text" | "arrow" | "line" | "frame";

export interface ElementParams {
  type: ElementType;
  id?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  label?: string;
  name?: string;
  groupIds?: string[];
  strokeColor?: string;
  backgroundColor?: string;
  strokeStyle?: "solid" | "dashed" | "dotted";
  strokeWidth?: number;
  roughness?: number;
  fontSize?: number;
  fontFamily?: number;
  fillStyle?: "solid" | "hachure" | "cross-hatch";
  points?: [number, number][];
  roundness?: number | null;
}

export interface UpdateElementParams {
  id: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  text?: string;
  label?: string;
  name?: string;
  groupIds?: string[];
  strokeColor?: string;
  backgroundColor?: string;
  strokeStyle?: "solid" | "dashed" | "dotted";
  strokeWidth?: number;
  roughness?: number;
  fontSize?: number;
  fontFamily?: number;
  fillStyle?: "solid" | "hachure" | "cross-hatch";
  points?: [number, number][];
}

export interface ConnectParams {
  startId: string;
  endId: string;
  label?: string;
  strokeColor?: string;
  strokeStyle?: "solid" | "dashed" | "dotted";
  strokeWidth?: number;
  startAnchor?: [number, number];
  endAnchor?: [number, number];
}

export interface SceneSummary {
  totalElements: number;
  elementTypes: Record<string, number>;
  viewportWidth: number;
  viewportHeight: number;
}

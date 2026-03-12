import type { ElementParams, UpdateElementParams, ConnectParams } from "./types.js";

export type DistributiveOmit<T, K extends keyof any> = T extends any ? Omit<T, K> : never;

// Registration message (sent after connect)
export interface RegisterMessage {
  type: "register";
  role: "browser" | "mcp";
}

// MCP Server -> Browser
export interface GetElementsMessage {
  type: "get_elements";
  requestId: string;
}

export interface CreateElementMessage {
  type: "create_element";
  requestId: string;
  element: ElementParams;
}

export interface UpdateElementMessage {
  type: "update_element";
  requestId: string;
  update: UpdateElementParams;
}

export interface DeleteElementMessage {
  type: "delete_element";
  requestId: string;
  elementId: string;
}

export interface ConnectElementsMessage {
  type: "connect_elements";
  requestId: string;
  connection: ConnectParams;
}

export interface GetSummaryMessage {
  type: "get_summary";
  requestId: string;
}

export interface ExportSceneMessage {
  type: "export_scene";
  requestId: string;
}

export interface ImportSceneMessage {
  type: "import_scene";
  requestId: string;
  elements: unknown[];
}

export interface ExportPngMessage {
  type: "export_png";
  requestId: string;
}

export interface BatchMessage {
  type: "batch";
  requestId: string;
  commands: DistributiveOmit<CommandMessage, "requestId">[];
}

export type CommandMessage =
  | GetElementsMessage
  | CreateElementMessage
  | UpdateElementMessage
  | DeleteElementMessage
  | ConnectElementsMessage
  | GetSummaryMessage
  | ExportSceneMessage
  | ImportSceneMessage
  | ExportPngMessage
  | BatchMessage;

// Browser -> MCP Server
export interface ResponseMessage {
  type: "response";
  requestId: string;
  data: unknown;
}

export interface ErrorMessage {
  type: "error";
  requestId: string;
  message: string;
}

export type ResultMessage = ResponseMessage | ErrorMessage;

export type WsMessage = RegisterMessage | CommandMessage | ResultMessage;

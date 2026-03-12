import WebSocket from "ws";

const TIMEOUT_MS = 5000;
const RECONNECT_INTERVAL_MS = 3000;

type PendingRequest = {
  resolve: (data: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

export class BridgeClient {
  private ws: WebSocket | null = null;
  private pending = new Map<string, PendingRequest>();
  private requestCounter = 0;
  private url: string;
  private connected = false;

  constructor(url: string) {
    this.url = url;
  }

  /** Fire-and-forget: reconnects forever in background (for MCP server) */
  start(): void {
    this.connectLoop();
  }

  /** Connect once and resolve when connected (for CLI) */
  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      ws.on("open", () => {
        this.ws = ws;
        this.connected = true;
        ws.send(JSON.stringify({ type: "register", role: "mcp" }));
        this.attachListeners(ws);
        resolve();
      });
      ws.on("error", (err) => {
        ws.removeAllListeners();
        ws.terminate();
        reject(new Error(`Cannot connect to ${this.url}: ${err.message}`));
      });
    });
  }

  close(): void {
    if (this.ws) {
      this.ws.removeAllListeners();
      this.ws.close();
      this.ws = null;
      this.connected = false;
    }
  }

  private attachListeners(ws: WebSocket): void {
    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        const pending = this.pending.get(msg.requestId);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.pending.delete(msg.requestId);
        if (msg.type === "error") {
          pending.reject(new Error(msg.message));
        } else {
          pending.resolve(msg.data);
        }
      } catch {}
    });
    ws.on("close", () => {
      this.connected = false;
      this.ws = null;
    });
  }

  private connectLoop(): void {
    const ws = new WebSocket(this.url);

    ws.on("open", () => {
      this.ws = ws;
      this.connected = true;
      ws.send(JSON.stringify({ type: "register", role: "mcp" }));
      console.error("[bridge] connected to relay");
      this.attachListeners(ws);
      // override close to reconnect
      ws.on("close", () => {
        this.connected = false;
        this.ws = null;
        console.error("[bridge] disconnected, reconnecting...");
        setTimeout(() => this.connectLoop(), RECONNECT_INTERVAL_MS);
      });
    });

    ws.on("error", () => {
      ws.removeAllListeners();
      ws.terminate();
      this.connected = false;
      this.ws = null;
      setTimeout(() => this.connectLoop(), RECONNECT_INTERVAL_MS);
    });
  }

  send(message: Record<string, unknown>): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (!this.ws || !this.connected) {
        reject(
          new Error(
            "Not connected to relay. Make sure the frontend is running (npm run dev -w packages/frontend) and the browser tab is open."
          )
        );
        return;
      }

      const requestId = `req_${++this.requestCounter}_${Date.now()}`;
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error("Request timed out (5s). Is the browser tab open?"));
      }, TIMEOUT_MS);

      this.pending.set(requestId, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ ...message, requestId }));
    });
  }
}

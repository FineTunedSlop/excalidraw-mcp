import type { Plugin } from "vite";
import { WebSocketServer, WebSocket } from "ws";

export function wsRelayPlugin(): Plugin {
  return {
    name: "ws-relay",
    configureServer(server) {
      const wss = new WebSocketServer({ noServer: true });
      const clients: Record<string, WebSocket> = {};

      server.httpServer?.on("upgrade", (req, socket, head) => {
        if (req.url !== "/ws") return;
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit("connection", ws, req);
        });
      });

      wss.on("connection", (ws) => {
        let role: string | null = null;

        ws.on("message", (raw) => {
          const msg = JSON.parse(String(raw));

          if (msg.type === "register") {
            role = msg.role;
            clients[msg.role] = ws;
            console.log(`[ws-relay] ${msg.role} registered`);
            return;
          }

          // Relay: browser messages go to mcp, mcp messages go to browser
          const target = role === "browser" ? clients["mcp"] : clients["browser"];
          if (target && target.readyState === WebSocket.OPEN) {
            target.send(String(raw));
          }
        });

        ws.on("close", () => {
          if (role && clients[role] === ws) {
            delete clients[role];
            console.log(`[ws-relay] ${role} disconnected`);
          }
        });
      });
    },
  };
}

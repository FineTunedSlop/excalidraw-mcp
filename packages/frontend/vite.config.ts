import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { wsRelayPlugin } from "./vite-ws-plugin.js";

export default defineConfig({
  plugins: [react(), wsRelayPlugin()],
  define: {
    "process.env.IS_PREACT": JSON.stringify("false"),
  },
});

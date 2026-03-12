import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
  },
  define: {
    "process.env.IS_PREACT": JSON.stringify("false"),
  },
});

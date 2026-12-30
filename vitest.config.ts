import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests for the ported FundsXP AI engine (src/lib/fundsxp). Same settings as FundsXPAI.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
    testTimeout: 20_000,
  },
});

import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      "cloudflare:workers": fileURLToPath(new URL("./tests/fixtures/cloudflare-workers.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: mode === "cpu" ? ["tests/subscription.cpu.ts"] : ["tests/**/*.test.ts"],
  },
}));

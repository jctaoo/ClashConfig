import { execFileSync } from "node:child_process";
import path from "path";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ isPreview }) => ({
  plugins: [
    // Preview serves the font already emitted by the build.
    !isPreview && {
      name: "wordmark-font",
      configResolved({ root }) {
        execFileSync(process.execPath, [path.join(root, "scripts/generate-wordmark-font.mjs")], {
          cwd: root,
          stdio: "inherit",
        });
      },
    },
    react(),
    tailwindcss(),
    cloudflare(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));

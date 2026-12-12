import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  // Relative base so the build works on GitHub Pages project sites and file://.
  base: "./",
  resolve: {
    alias: {
      "@chartedlife/chart-engine": fileURLToPath(
        new URL("../../packages/chart-engine/src/index.ts", import.meta.url),
      ),
      "@chartedlife/clats-core": fileURLToPath(
        new URL("../../packages/clats-core/src/index.ts", import.meta.url),
      ),
    },
  },
});

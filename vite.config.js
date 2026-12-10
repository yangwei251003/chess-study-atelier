import { defineConfig } from "vite";
import { offlineAssets } from "./scripts/offline.mjs";
export default defineConfig({
  plugins: [
    { name: "offline-course", apply: "build", closeBundle: offlineAssets },
  ],
  base: "./",
  build: { chunkSizeWarningLimit: 750 },
});

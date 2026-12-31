import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        admin: resolve(__dirname, "admin.html"),
      },
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react") || id.includes("node_modules/scheduler")) {
            return "react-vendor";
          }
          if (id.includes("node_modules/@material/material-color-utilities")) {
            return "color-engine";
          }
          if (id.includes("node_modules/marked")) {
            return "markdown-vendor";
          }
          return undefined;
        },
      },
    },
  },
});

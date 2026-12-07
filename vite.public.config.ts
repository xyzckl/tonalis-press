import { defineConfig } from "vite";
import { resolve } from "node:path";

/**
 * Dedicated deterministic build for Public SSR runtime & styles:
 * outputs exact /assets/public.js and /assets/public.css into dist/client/.
 */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "dist/client",
    emptyOutDir: false,
    cssCodeSplit: false,
    sourcemap: false,
    lib: {
      entry: resolve(__dirname, "src/client/public/main.ts"),
      formats: ["es"],
      fileName: () => "assets/public.js",
    },
    rollupOptions: {
      output: {
        assetFileNames: (assetInfo) => {
          const name = assetInfo.names?.[0] ?? "";
          if (name.endsWith(".css")) return "assets/public.css";
          return "assets/[name]-[hash][extname]";
        },
      },
    },
  },
});

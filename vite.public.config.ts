import { defineConfig } from "vite";
import { resolve } from "node:path";

/**
 * Dedicated deterministic build for Public SSR runtime & styles:
 * outputs exact /assets/public.js and /assets/public.css into dist/client/,
 * with full esbuild minification and lazy dynamic chunk splitting for /design-preview & demos.
 */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "dist/client",
    emptyOutDir: false,
    cssCodeSplit: false,
    sourcemap: false,
    minify: "esbuild",
    rollupOptions: {
      input: resolve(__dirname, "src/client/public/main.ts"),
      output: {
        format: "es",
        entryFileNames: "assets/public.js",
        chunkFileNames: "assets/pub-[name]-[hash].js",
        assetFileNames: (assetInfo) => {
          const name = assetInfo.names?.[0] ?? "";
          if (name.endsWith(".css")) return "assets/public.css";
          return "assets/[name]-[hash][extname]";
        },
      },
    },
  },
});

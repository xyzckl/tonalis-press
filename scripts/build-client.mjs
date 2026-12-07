import { build } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(fileURLToPath(new URL("..", import.meta.url)));

async function run() {
  // 1. Build lightweight public SSR enhancement bundle (zero React dependency, deterministic CSS/JS paths)
  await build({
    root: rootDir,
    configFile: false,
    publicDir: false,
    build: {
      outDir: "dist/client",
      emptyOutDir: true,
      cssCodeSplit: false,
      sourcemap: false,
      rollupOptions: {
        input: resolve(rootDir, "src/client/public/main.ts"),
        output: {
          format: "es",
          entryFileNames: "assets/public.js",
          inlineDynamicImports: true,
          assetFileNames: (info) => {
            const name = info.names?.[0] ?? "";
            if (name.endsWith(".css")) return "assets/public.css";
            return "assets/[name]-[hash][extname]";
          },
        },
      },
    },
  });

  // 2. Build independent React 19 Admin SPA into the same Workers Static Assets directory
  await build({
    root: rootDir,
    configFile: false,
    publicDir: false,
    plugins: [react()],
    build: {
      outDir: "dist/client",
      emptyOutDir: false,
      sourcemap: false,
      rollupOptions: {
        input: {
          admin: resolve(rootDir, "admin.html"),
        },
        output: {
          entryFileNames: "assets/[name]-[hash].js",
          chunkFileNames: "assets/chunks/[name]-[hash].js",
          assetFileNames: "assets/[name]-[hash][extname]",
        },
      },
    },
  });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

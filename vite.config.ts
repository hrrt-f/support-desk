import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

// The app downloads the compressed copies in public/db, so the full-size ones PGlite refers to are left out.
const withoutFullSizeDatabase: Plugin = {
  name: "without-full-size-database",
  generateBundle(_, bundle) {
    for (const file of Object.keys(bundle)) if (/(pglite|initdb)-[^/]*\.(wasm|data)$/.test(file)) delete bundle[file];
  },
};

export default defineConfig({
  base: "./",
  plugins: [react(), withoutFullSizeDatabase],
  optimizeDeps: { exclude: ["@electric-sql/pglite"] },
  test: { include: ["tests/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 60_000 },
});

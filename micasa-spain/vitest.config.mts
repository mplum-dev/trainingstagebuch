import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  resolve: { alias: { "@": r("./src"), "server-only": r("./tests/empty.ts") } },
  test: { include: ["tests/{unit,db}/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 60_000 },
});

import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  test: { include: ["tests/unit/**/*.test.ts"], testTimeout: 30000, env: { GEOCODER: "off", TRANSIT_DATA_DIR: "/nonexistent" } },
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
});

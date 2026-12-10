import { defineConfig } from "@playwright/test";

const dir = `/tmp/nexora-e2e-${Date.now()}`;
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  workers: 1,
  use: { baseURL: "http://localhost:3200", viewport: { width: 1440, height: 950 }, locale: "pt-BR" },
  webServer: {
    command: "npx next dev -p 3200",
    url: "http://localhost:3200/login",
    timeout: 180_000,
    reuseExistingServer: false,
    env: { PGLITE_DIR: dir, GEOCODER: "off", ADMIN_EMAIL: "admin@e2e.test", ADMIN_PASSWORD: "SenhaE2E12345", NEXT_DIST_DIR: ".next-e2e" },
  },
});

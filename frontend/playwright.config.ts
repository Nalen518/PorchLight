import { defineConfig } from "@playwright/test";

// Browser tests never reach the real Gateway or OpenUI Cloud: e2e/stubs.ts answers every outside call.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  use: { baseURL: "http://localhost:3001", trace: "retain-on-failure" },
  projects: [
    { name: "mobile-375", use: { viewport: { width: 375, height: 812 }, hasTouch: true } },
    { name: "desktop-1280", use: { viewport: { width: 1280, height: 900 } } },
  ],
  webServer: { command: "npm run dev -- -p 3001", url: "http://localhost:3001", reuseExistingServer: true, timeout: 120_000 },
});

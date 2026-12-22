import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  timeout: 60000,
  workers: 1,
  use: {
    channel: process.env.BROWSER_CHANNEL || "msedge",
    baseURL: "http://127.0.0.1:4181",
    viewport: { width: 1366, height: 768 },
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4181 --strictPort",
    url: "http://127.0.0.1:4181",
  },
});

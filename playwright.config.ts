import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  timeout: 55000,
  use: {
    baseURL: process.env.APP_URL || "http://127.0.0.1:4173/",
    channel: "chrome",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    actionTimeout: 12000,
  },
  webServer: process.env.APP_URL
    ? undefined
    : {
        command: "npm run preview -- --host 127.0.0.1 --strictPort",
        url: "http://127.0.0.1:4173/",
      },
});

import { defineConfig } from "@playwright/test";

const clientUrl = "http://127.0.0.1:5173";
const apiUrl = "http://127.0.0.1:4000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    baseURL: clientUrl,
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node server/src/e2eServer.js",
      url: `${apiUrl}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NODE_ENV: "test",
        PORT: "4000",
        CLIENT_ORIGIN: clientUrl,
        COOKIE_SECURE: "false",
        AI_PROVIDER: "mock",
        E2E_ADMIN_EMAIL: "e2e-admin@example.com",
        E2E_ADMIN_PASSWORD: "Example-admin-pass-123",
      },
    },
    {
      command: "npm run dev --workspace client -- --host 127.0.0.1 --port 5173",
      url: clientUrl,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        VITE_API_URL: apiUrl,
        VITE_SOCKET_URL: apiUrl,
      },
    },
  ],
});

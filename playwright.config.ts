import { defineConfig, devices } from "@playwright/test"

// Runs against a production build: `npm run test:e2e` builds first.
// Browsers run headless with Playwright's own bundled builds.
const PORT = 3100

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // A page can take seconds to hydrate on a busy machine.
  workers: 4,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: "unit", testMatch: /unit[\\/].*\.spec\.ts/ },
    { name: "desktop", testMatch: /e2e[\\/](?!phone).*\.spec\.ts/, use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", testMatch: /e2e[\\/]phone.*\.spec\.ts/, use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
  ],
})

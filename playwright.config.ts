import { randomBytes, scryptSync } from "node:crypto"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { defineConfig, devices } from "@playwright/test"

// Runs against a production build: `npm run test:e2e` builds first.
// Browsers run headless with Playwright's own bundled builds.
const PORT = 3100

// The admin area runs in the tests with a password, secret and gallery folder
// made fresh for each run, so no real value is ever needed or stored. Workers
// load this file again and inherit the values instead of making new ones.
if (!process.env.TEST_ADMIN_PASSWORD) {
  const password = randomBytes(18).toString("base64url")
  const salt = randomBytes(16)
  const key = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 })
  Object.assign(process.env, {
    TEST_ADMIN_PASSWORD: password,
    ADMIN_PASSWORD_HASH: `scrypt:16384:8:1:${salt.toString("base64url")}:${key.toString("base64url")}`,
    ADMIN_SESSION_SECRET: randomBytes(32).toString("base64url"),
    ADMIN_ORIGIN: `http://localhost:${PORT}`,
    ADMIN_CLIENT_IP_HEADER: "cf-connecting-ip",
    ADMIN_TOTP_SECRET: "",
    GALLERY_DIR: mkdtempSync(join(tmpdir(), "rejectos-gallery-")),
  })
}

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

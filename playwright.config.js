import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    // Safari's engine, the one that matters most. Only in CI, where it can be installed.
    ...(process.env.CI ? [{ name: 'safari', testMatch: 'game.spec.js', use: { ...devices['iPhone 14'] } }] : []),
  ],
  webServer: {
    command: `node scripts/serve.js ${PORT}`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
});

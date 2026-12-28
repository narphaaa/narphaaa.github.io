import { defineConfig, devices } from '@playwright/test';

// CHROME=/path/to/chrome uses a browser you already have instead of Playwright's own.
// the flag draws 3D without a graphics card, for "go in".
const launchOptions = { args: ['--enable-unsafe-swiftshader'], ...(process.env.CHROME && { executablePath: process.env.CHROME }) };

export default defineConfig({
  testDir: 'test/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 20_000,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: 'http://localhost:4174', launchOptions, trace: 'retain-on-failure' },
  webServer: { command: 'node scripts/serve.mjs --once --port 4174 --out test-results/site --data test/fixtures/github.json', url: 'http://localhost:4174', reuseExistingServer: false },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1200, height: 900 } }, testIgnore: /phone/ },
    { name: 'phone', use: { ...devices['Pixel 7'], launchOptions }, testMatch: /phone|page/ },
  ],
});

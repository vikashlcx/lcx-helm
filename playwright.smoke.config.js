import { defineConfig } from '@playwright/test';

// Smoke tests run against a real deployment: SMOKE_URL=https://... npm run test:smoke
// For protected Vercel URLs, VERCEL_AUTOMATION_BYPASS_SECRET lets the tests in.
const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
export default defineConfig({
  testDir: 'tests/smoke',
  timeout: 45_000,
  retries: 2,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: process.env.SMOKE_URL,
    extraHTTPHeaders: bypass ? { 'x-vercel-protection-bypass': bypass, 'x-vercel-set-bypass-cookie': 'true' } : {},
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});

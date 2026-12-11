// Smoke tests: quick checks that a deployed LCX Helm is healthy.
// They never sign in or change data, so they are safe to run against production.
import { test, expect } from '@playwright/test';

const expected = process.env.EXPECTED_VERSION; // e.g. 1.4.0, set by the release pipeline
const supabaseUrl = process.env.SMOKE_SUPABASE_URL;
const supabaseKey = process.env.SMOKE_SUPABASE_KEY;

test.beforeAll(() => {
  if (!process.env.SMOKE_URL) throw new Error('Set SMOKE_URL to the deployment to check');
});

test('the site answers quickly with its security headers', async ({ request }) => {
  const started = Date.now();
  const res = await request.get('/');
  expect(res.status()).toBe(200);
  expect(Date.now() - started, 'first response time (ms)').toBeLessThan(5000);
  const h = res.headers();
  expect(h['content-security-policy'], 'content security policy').toContain("default-src 'self'");
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['strict-transport-security']).toBeTruthy();
});

test('the sign-in page loads with no errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|favicon/.test(m.text())) errors.push(m.text()); });
  await page.goto('/');
  await expect(page).toHaveTitle(/LCX Helm/);
  // "Setup needed" here would mean the build is missing its Supabase settings
  await expect(page.locator('#authBox h1')).toHaveText('Sign in to continue', { timeout: 15_000 });
  await expect(page.locator('#em')).toBeVisible();
  expect(errors).toEqual([]);
});

test('this is the release we meant to ship', async ({ page }) => {
  test.skip(!expected, 'No EXPECTED_VERSION given');
  await page.goto('/');
  await expect(page.locator('meta[name="lcx-version"]')).toHaveAttribute('content', expected);
});

test('the app files and logo are served', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('body')).toHaveClass(/authing/);
  for (const p of ['/brand/lcx-mark.svg', '/app/core.js', '/app/views.js', '/app/ui.js', '/robots.txt']) {
    expect((await request.get(p)).status(), p).toBe(200);
  }
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
});

test('the database and sign-in service are reachable', async ({ request }) => {
  test.skip(!supabaseUrl || !supabaseKey, 'No Supabase address given');
  const res = await request.get(`${supabaseUrl}/auth/v1/health`, { headers: { apikey: supabaseKey } });
  expect(res.status()).toBe(200);
});

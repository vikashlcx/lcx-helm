// Browser tests: sign-in, two-factor, roles and the main screens.
// The site is the real build; Supabase is replaced by tests/e2e/mock-supabase.js.
import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

test.beforeEach(async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.__errors = errors;
  await page.addInitScript({ path: path.join(here, 'seed.js') });
  await page.addInitScript({ path: path.join(here, 'mock-supabase.js') });
});
test.afterEach(async ({ page }) => {
  expect(page.__errors, 'no errors in the page').toEqual([]);
});

async function signIn(page, email, password, code = '123456') {
  await page.goto('/');
  await page.fill('#em', email);
  await page.fill('#pw', password);
  await page.click('button[type=submit]');
  if (code) {
    await page.fill('#code', code);
    await page.click('button[type=submit]');
  }
  await expect(page.locator('body')).not.toHaveClass(/authing/);
  // wait until the app has loaded its data and drawn the sidebar
  await expect(page.locator('#side a').first()).toBeVisible();
}

test('sign-in page shows the LCX Helm brand', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#authBox h1')).toHaveText('Sign in to continue');
  await expect(page.locator('#authBox .brand')).toContainText('LCX Helm');
});

test('wrong password is refused', async ({ page }) => {
  await page.goto('/');
  await page.fill('#em', 'member@example.com');
  await page.fill('#pw', 'not-the-password');
  await page.click('button[type=submit]');
  await expect(page.locator('.err')).toContainText("don't match");
});

test('someone without an account gets no access', async ({ page }) => {
  await page.goto('/');
  await page.fill('#em', 'stranger@example.org');
  await page.fill('#pw', 'stranger-pass-1');
  await page.click('button[type=submit]');
  await expect(page.locator('#authBox h1')).toHaveText('No access yet');
});

test('forgot password sends a reset link back to this site', async ({ page }) => {
  await page.goto('/');
  await page.click('#forgot');
  await page.fill('#em', 'member@example.com');
  await page.click('button[type=submit]');
  await expect(page.locator('.ok')).toBeVisible();
  expect(await page.evaluate(() => window.__reset.o.redirectTo)).toContain('flow=recovery');
});

test('first sign-in sets up two-factor, then the app opens', async ({ page }) => {
  await page.goto('/');
  await page.fill('#em', 'member@example.com');
  await page.fill('#pw', 'member-pass-1234');
  await page.click('button[type=submit]');
  await expect(page.locator('#authBox h1')).toHaveText('Set up two-factor sign-in');
  await page.fill('#code', '000000');
  await page.click('button[type=submit]');
  await expect(page.locator('.err')).toContainText("didn't work");
  await page.fill('#code', '123456');
  await page.click('button[type=submit]');
  await expect(page.locator('body')).not.toHaveClass(/authing/);
  await page.click('#meBtn');
  await expect(page.locator('#mepanel')).toContainText('Mona Member');
});

test('a member can create a work item and it is saved', async ({ page }) => {
  await signIn(page, 'member@example.com', 'member-pass-1234');
  await page.keyboard.press('c');
  await page.fill('#mform [name=title]', 'Test work item from CI');
  await page.locator('#mform button:not([type=button])').last().click();
  await expect.poll(() => page.evaluate(() => [...window.__docs.values()].some((d) => d.title === 'Test work item from CI'))).toBe(true);
});

test('changes from other people show up live', async ({ page }) => {
  await signIn(page, 'member@example.com', 'member-pass-1234');
  await page.evaluate(() => { location.hash = 'list'; });
  await page.evaluate(() => window.__emitDoc('issues/lg-1', { ...window.__docs.get('issues/lg-1'), title: 'Renamed by someone else' }));
  await expect(page.locator('text=Renamed by someone else')).toHaveCount(1);
});

test('members cannot see admin controls', async ({ page }) => {
  await signIn(page, 'member@example.com', 'member-pass-1234');
  await page.evaluate(() => { location.hash = 'people'; });
  await expect(page.locator('#inviteAcct')).toHaveCount(0);
});

test('an admin can add a person with a temporary password and change roles', async ({ page }) => {
  await signIn(page, 'admin@example.com', 'admin-pass-1234');
  await page.evaluate(() => { location.hash = 'people'; });
  await page.click('#inviteAcct');
  await page.fill('#mform [name=name]', 'Nina New');
  await page.locator('#mform [name=role]').focus();
  await expect(page.locator('#mform [name=email]')).toHaveValue('nina@example.com');
  await page.locator('#mform button:not([type=button])').last().click();
  await expect.poll(() => page.evaluate(() => window.__calls.filter((c) => c.fn).pop()?.body.action)).toBe('invite');
  await page.selectOption('[data-acctrole="u-member"]', 'viewer');
  await expect.poll(() => page.evaluate(() => window.__members.get('u-member').role)).toBe('viewer');
});

test('viewers are read only, even if they try to write directly', async ({ page }) => {
  await signIn(page, 'viewer@example.com', 'viewer-pass-1234');
  await page.evaluate(() => { location.hash = 'backlog'; });
  await expect(page.locator('text=view-only').first()).toBeVisible();
  const result = await page.evaluate(() => window.claude.use('db').then((d) => d.doc('issues/x1').set({ title: 'nope' })).then(() => 'saved', (e) => 'blocked'));
  expect(result).toBe('blocked');
});

test('every main screen opens', async ({ page }) => {
  await signIn(page, 'admin@example.com', 'admin-pass-1234');
  for (const v of ['foryou', 'home', 'timeline', 'backlog', 'board', 'calendar', 'list', 'reports', 'releases', 'golive', 'weekly', 'workload', 'decisions', 'pages', 'filters', 'dashboards', 'spaces', 'people', 'settings']) {
    await page.evaluate((h) => { location.hash = h; }, v);
    await expect(page.locator('#main')).not.toBeEmpty();
  }
  await page.evaluate(() => { location.hash = 'home'; });
  await expect(page.locator('.spav.img img').first()).toHaveAttribute('src', /lcx-mark\.svg/);
});

test('nothing spills off the side on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, 'admin@example.com', 'admin-pass-1234');
  for (const v of ['home', 'backlog', 'board', 'list', 'filters', 'people']) {
    await page.evaluate((h) => { location.hash = h; }, v);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), v).toBeLessThanOrEqual(392);
  }
});

test('the side rail collapses, and the phone menu opens and closes', async ({ page }) => {
  await signIn(page, 'admin@example.com', 'admin-pass-1234');
  await page.click('#sideBtn');
  await expect(page.locator('body')).toHaveClass(/collapsed/);
  expect((await page.locator('#rail').boundingBox()).width).toBeLessThan(90);
  await page.click('#sideBtn');
  await expect(page.locator('body')).not.toHaveClass(/collapsed/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#mobBtn');
  await expect(page.locator('body')).toHaveClass(/mopen/);
  await page.locator('#side a[href="#dashboards"]').click();
  await expect(page.locator('body')).not.toHaveClass(/mopen/);
  await expect(page).toHaveURL(/#dashboards/);
  await page.click('#mobNew');
  await expect(page.locator('#modal')).toHaveClass(/on/);
});

test('import adds epics and links items without overwriting what is already set', async ({ page }) => {
  await signIn(page, 'admin@example.com', 'admin-pass-1234');
  const file = { format: 'lcx-helm-export', version: 1, docs: [
    { coll: 'issues', id: 'epic-x', data: { key: 'EP-X', kind: 'epic', project: 'lib', title: 'Test epic', status: 'Done', labels: ['delivered-launch'] } },
    { coll: 'issues', id: 't-1', mode: 'merge', fill: true, ifMissing: 'skip', data: { parent: 'epic-x', version: 'Should not replace' } },
    { coll: 'issues', id: 'gone', mode: 'merge', fill: true, ifMissing: 'skip', data: { parent: 'epic-x' } },
    { coll: 'projects', id: 'lib', mode: 'merge', ifMissing: 'skip', unionBy: { versions: 'name' }, data: { versions: [{ name: 'R1', released: true }] } },
  ], files: {}, names: {} };
  await page.evaluate(() => { window.__docs.set('issues/t-1', { ...window.__docs.get('issues/t-1'), version: 'Mine' }); location.hash = 'settings'; });
  await page.click('[data-settab=data]');
  await page.setInputFiles('#importFile', { name: 'demo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.locator('#importMsg')).toContainText('Done');
  await expect(page.locator('#importMsg')).toContainText('1 skipped');
  const t1 = await page.evaluate(() => window.__docs.get('issues/t-1'));
  expect(t1.parent).toBe('epic-x');
  expect(t1.version).toBe('Mine');
  expect(t1.title).toBe('Write release notes');
  expect(await page.evaluate(() => window.__docs.get('projects/lib').versions.map((v) => v.name))).toEqual(['R1']);
  expect(await page.evaluate(() => window.__docs.get('projects/lib').statuses.length)).toBe(5);
});

test('Claude connector: approving needs a full sign-in with two-factor, then sends you back', async ({ page }) => {
  await page.goto('/oauth/consent?authorization_id=auth-1');
  await page.fill('#em', 'admin@example.com');
  await page.fill('#pw', 'admin-pass-1234');
  await page.click('button[type=submit]');
  await expect(page.locator('#authBox h1')).toHaveText('Enter your two-factor code');
  await page.fill('#code', '123456');
  await page.click('button[type=submit]');
  await expect(page.locator('#authBox h1')).toHaveText('Allow Claude to use LCX Helm?');
  await expect(page.locator('.consent')).toContainText('Create and update items');
  await expect(page.locator('#authBox')).toContainText('Asha Admin');
  await page.click('#allow');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('mock.consent') || '{}').ok)).toBe(true);
  await expect(page).toHaveURL(/\/#approved$/);
});

test('Claude connector: viewers see it is view only, and can cancel', async ({ page }) => {
  await page.goto('/oauth/consent?authorization_id=auth-2');
  await page.fill('#em', 'viewer@example.com');
  await page.fill('#pw', 'viewer-pass-1234');
  await page.click('button[type=submit]');
  await page.fill('#code', '123456');
  await page.click('button[type=submit]');
  await expect(page.locator('.consent')).toContainText('View only');
  await page.click('#deny');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('mock.consent') || '{}').ok)).toBe(false);
});

test('a short item link from Slack opens the item after sign-in', async ({ page }) => {
  await page.goto('/i/t-1');
  await page.fill('#em', 'admin@example.com');
  await page.fill('#pw', 'admin-pass-1234');
  await page.click('button[type=submit]');
  await page.fill('#code', '123456');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/#i-t-1$/);
  await expect(page.locator('#scrim')).toHaveClass(/on/);
  await expect(page.locator('#scrim')).toContainText('Write release notes');
});

test('kanban: flow numbers, expedite lane for Critical work, aging and quick add', async ({ page }) => {
  await signIn(page, 'admin@example.com', 'admin-pass-1234');
  await page.goto('/#kanban');
  await expect(page.locator('.kflow')).toContainText('in progress');
  await expect(page.locator('.kflow')).toContainText('average cycle time');
  // Critical item sits in the Expedite lane
  const expedite = page.locator('.lane.klane-x');
  await expect(expedite).toContainText('Security review done');
  await expect(expedite).not.toContainText('Balance shows twice');
  // add straight into the first column of the Standard lane
  const add = page.locator('.lane:not(.klane-x) .kqa input');
  await add.fill('Write the kanban guide');
  await add.press('Enter');
  await expect(page.locator('#toast')).toContainText('Added');
  await expect(page.locator('.lane:not(.klane-x) .col[data-col="Not started"]')).toContainText('Write the kanban guide');
  // adding in the Expedite lane makes it Critical
  const addX = page.locator('.lane.klane-x .kqa input');
  await addX.fill('Hotfix the bridge');
  await addX.press('Enter');
  await expect(expedite).toContainText('Hotfix the bridge');
  const pri = await page.evaluate(() => [...window.__docs.entries()].find(([, d]) => d.title === 'Hotfix the bridge')?.[1].priority);
  expect(pri).toBe('Critical');
});

test('kanban: drag a card to another column changes its status', async ({ page }) => {
  await signIn(page, 'admin@example.com', 'admin-pass-1234');
  await page.goto('/#kanban');
  await page.selectOption('#kswimSel', '');
  await page.dragAndDrop('.card[data-id="t-1"]', '.kboard .col[data-col="In review"]');
  await expect(page.locator('.kboard .col[data-col="In review"]')).toContainText('Write release notes');
  expect(await page.evaluate(() => window.__docs.get('issues/t-1').status)).toBe('In review');
});

test('kanban: a full column stops new work when the admin turns on the hard limit', async ({ page }) => {
  await signIn(page, 'admin@example.com', 'admin-pass-1234');
  await page.goto('/#kanban');
  await page.selectOption('#kswimSel', '');
  await page.click('#kset');
  const ip = await page.evaluate(() => JSON.parse(JSON.stringify(window.__docs.get('projects/lib').statuses || [])).find((s) => s.name === 'In progress')?.id);
  await page.fill(`#mform input[name="wip_${ip || 's2'}"]`, '2');
  await page.check('#mform input[name="strictWip"]');
  await page.click('#mform button.pri');
  await expect(page.locator('.kboard .col[data-col="In progress"] .colh')).toContainText('max 2');
  await expect(page.locator('.kboard .col[data-col="In progress"] .colh')).toContainText('Full');
  await page.dragAndDrop('.card[data-id="t-1"]', '.kboard .col[data-col="In progress"]');
  await expect(page.locator('#toast')).toContainText('is full');
  expect(await page.evaluate(() => window.__docs.get('issues/t-1').status)).toBe('Not started');
});

test('kanban: columns fold away and come back; quick filters narrow the board', async ({ page }) => {
  await signIn(page, 'member@example.com', 'member-pass-1234');
  await page.goto('/#kanban');
  await expect(page.locator('#kset')).toHaveCount(0);   // only admins change board settings
  await page.selectOption('#kswimSel', '');
  await page.click('.kboard .col[data-col="Done"] .kfold');
  await expect(page.locator('.kboard .col[data-col="Done"].collapsed')).toBeVisible();
  await page.click('[data-kshowall]');
  await expect(page.locator('.kboard .col[data-col="Done"].collapsed')).toHaveCount(0);
  await page.click('label:has(#fmine)');
  await expect(page.locator('.kboard')).toContainText('Write release notes');     // Mona's
  await expect(page.locator('.kboard')).not.toContainText('Security review done'); // Asha's
  await page.click('label:has(#fmine)');
  await page.click('[data-kq="blocked"]');
  await expect(page.locator('.kboard')).not.toContainText('Write release notes');
});

test('kanban: work stuck in one status shows its age and counts as aging', async ({ page }) => {
  await signIn(page, 'admin@example.com', 'admin-pass-1234');
  await page.goto('/#kanban');
  await page.evaluate(() => {
    const d = { ...window.__docs.get('issues/t-2') };
    const t = new Date(Date.now() - 8 * 864e5).toISOString();
    d.history = [...(d.history || []), { t, by: 'u-member', f: 'status', from: 'Not started', to: 'In progress' }];
    window.__emitDoc('issues/t-2', d);
  });
  const card = page.locator('.card[data-id="t-2"]');
  await expect(card).toHaveClass(/stale/);
  await expect(card.locator('.age')).toHaveText('8d');
  await expect(page.locator('.kflow')).toContainText('1aging');
  await page.click('[data-kq="aging"]');
  await expect(page.locator('.kboard .card')).toHaveCount(1);
});

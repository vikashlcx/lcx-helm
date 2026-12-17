// Runs the real edge functions in Deno against a stand-in Supabase, and calls them like Claude and Slack do.
// Skipped when Deno isn't installed (set DENO_BIN to point at it).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { fakeSupabase } from './fake-supabase.mjs';

const DENO = process.env.DENO_BIN || 'deno';
let hasDeno = true;
try { execFileSync(DENO, ['--version']); } catch { hasDeno = false; }

const A = 'aaaaaaaa-0000-0000-0000-000000000001', M = 'aaaaaaaa-0000-0000-0000-000000000002';
const jwt = (claims) => 'h.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.s';
const OAUTH = jwt({ sub: M, client_id: 'claude-client', aal: 'aal1' });
const PLAIN = jwt({ sub: M, aal: 'aal1' });
let sb, procs = [];

async function start(fn, port, env = {}) {
  const p = spawn(DENO, ['run', '--allow-all', '--no-lock', `supabase/functions/${fn}/index.ts`], {
    env: { ...process.env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${port}`, SUPABASE_URL: sb.url, SUPABASE_SERVICE_ROLE_KEY: 'service', HELM_APP_URL: 'https://helm.example', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  procs.push(p);
  let log = '';
  p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 200; i++) {
    try { await fetch(`http://127.0.0.1:${port}/`, { method: 'OPTIONS' }); return; } catch { await new Promise((r) => setTimeout(r, 150)); }
  }
  throw new Error(`${fn} did not start:\n${log}`);
}

before(async () => {
  if (!hasDeno) return;
  sb = await fakeSupabase({
    users: { [OAUTH]: { id: M, email: 'ravi@example.com' }, [PLAIN]: { id: M, email: 'ravi@example.com' } },
    members: [{ user_id: A, email: 'asha@example.com', name: 'Asha Admin', role: 'admin', active: true }, { user_id: M, email: 'ravi@example.com', name: 'Ravi Member', role: 'member', active: true }],
    docs: [
      { coll: 'meta', id: 'team', data: { members: [{ name: 'Asha Admin', email: 'asha@example.com' }, { name: 'Ravi Member', email: 'ravi@example.com' }] } },
      { coll: 'issues', id: 'lib-1', data: { key: 'LIB-1', project: 'lib', kind: 'task', title: 'Existing', status: 'Not started', owners: [], priority: 'Normal' } },
    ],
  });
  await start('helm-mcp', 18101);
  await start('helm-slack', 18102, { SLACK_SIGNING_SECRET: 'slack-secret', SLACK_BOT_TOKEN: '' });
});
after(() => { procs.forEach((p) => p.kill()); sb?.close(); });

const mcp = (body, token) => fetch('http://127.0.0.1:18101/helm-mcp', {
  method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body),
});

test('connector: tells Claude where to sign in, then works as the signed-in person', { skip: !hasDeno && 'Deno not installed' }, async () => {
  const anon = await mcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.equal(anon.status, 401);
  const hdr = anon.headers.get('www-authenticate');
  assert.match(hdr, /resource_metadata=".*\/functions\/v1\/helm-mcp\/\.well-known\/oauth-protected-resource"/);
  const meta = await (await fetch('http://127.0.0.1:18101/helm-mcp/.well-known/oauth-protected-resource')).json();
  assert.equal(meta.authorization_servers[0], sb.url + '/auth/v1');
  assert.equal(meta.resource, sb.url + '/functions/v1/helm-mcp');

  assert.equal((await mcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, 'bad-token')).status, 401);
  assert.equal((await mcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, PLAIN)).status, 403, 'a password-only session is not enough');

  const init = await (await mcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } }, OAUTH)).json();
  assert.equal(init.result.protocolVersion, '2025-11-25');
  const created = await (await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'create_item', arguments: { title: 'Made in Claude', assignee: 'Asha', type: 'bug' } } }, OAUTH)).json();
  assert.equal(created.result.structuredContent.key, 'LIB-2', JSON.stringify(created));
  const row = sb.tables.docs.find((d) => d.id === 'lib-2');
  assert.equal(row.data.owner, 'Asha Admin');
  assert.equal(row.data.reporter, 'Ravi Member');
  const save = sb.calls.find((c) => c.path === '/rest/v1/rpc/helm_save');
  assert.equal(JSON.parse(save.body).p_via, 'claude');
  assert.equal(JSON.parse(save.body).p_actor, M);
  const found = await (await mcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'find_items', arguments: { text: 'claude' } } }, OAUTH)).json();
  assert.equal(found.result.structuredContent.items[0].url, 'https://helm.example/#i-lib-2');
});

async function signed(body, type, secret = 'slack-secret') {
  const ts = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = 'v0=' + Buffer.from(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`v0:${ts}:${body}`))).toString('hex');
  return fetch('http://127.0.0.1:18102/helm-slack', { method: 'POST', headers: { 'content-type': type, 'x-slack-request-timestamp': ts, 'x-slack-signature': sig }, body });
}

test('Slack app: refuses unsigned requests, answers Slack\'s URL check, acks commands quickly', { skip: !hasDeno && 'Deno not installed' }, async () => {
  assert.equal((await fetch('http://127.0.0.1:18102/helm-slack', { method: 'POST', body: 'command=/helm' })).status, 401);
  assert.equal((await signed('x=1', 'application/x-www-form-urlencoded', 'wrong')).status, 401);
  const chk = await signed(JSON.stringify({ type: 'url_verification', challenge: 'abc123' }), 'application/json');
  assert.equal(await chk.text(), 'abc123');
  const t0 = Date.now();
  const cmd = await signed(new URLSearchParams({ command: '/helm', text: 'help', user_id: 'U1', response_url: sb.url + '/hook' }).toString(), 'application/x-www-form-urlencoded');
  assert.equal(cmd.status, 200);
  assert.ok(Date.now() - t0 < 3000, 'answers Slack within 3 seconds');
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(sb.tables.helm_settings.some((s) => s.key === 'notify_url' && s.value === sb.url + '/functions/v1/helm-notify'), 'tells the database where to send changes');
});

// Tests for the Claude connector and Slack app, with made-up people and data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHelm } from '../../supabase/functions/_shared/helm.js';
import { memoryStore } from '../../supabase/functions/_shared/store.js';
import { handleMcp } from '../../supabase/functions/_shared/mcp.js';
import { verifySlack, parseCommand, planNotifications, itemIdFromUrl } from '../../supabase/functions/_shared/slack.js';
import { runCommand } from '../../supabase/functions/_shared/slack-commands.js';
import { askClaude } from '../../supabase/functions/_shared/ai.js';

const A = 'aaaaaaaa-0000-0000-0000-000000000001', M = 'aaaaaaaa-0000-0000-0000-000000000002', V = 'aaaaaaaa-0000-0000-0000-000000000003', G = 'aaaaaaaa-0000-0000-0000-000000000004';
const seed = () => memoryStore({
  members: [
    { user_id: A, email: 'asha@example.com', name: 'Asha Admin', role: 'admin', active: true },
    { user_id: M, email: 'ravi@example.com', name: 'Ravi Member', role: 'member', active: true },
    { user_id: V, email: 'vera@example.com', name: 'Vera Viewer', role: 'viewer', active: true },
    { user_id: G, email: 'gone@example.com', name: 'Gone Person', role: 'member', active: false },
  ],
  docs: {
    meta: { team: { members: [
      { name: 'Asha Admin', email: 'asha@example.com' }, { name: 'Ravi Member', email: 'ravi@example.com', aliases: ['RK'] },
      { name: 'Vera Viewer', email: 'vera@example.com' }, { name: 'Ravi Kumar', email: 'rk2@example.com' },
    ] } },
    projects: { tst: { key: 'TST', name: 'Test Space', statuses: [{ name: 'To do', cat: 'todo' }, { name: 'Doing', cat: 'doing' }, { name: 'Shipped', cat: 'done' }], versions: [{ name: 'v1' }] } },
    sprints: { 'sp-1': { project: 'lib', name: 'Sprint 7', state: 'active' } },
    issues: {
      'lib-1': { key: 'LIB-1', project: 'lib', kind: 'epic', title: 'Wallet launch', status: 'In progress', owner: 'Asha Admin', owners: ['Asha Admin'], priority: 'High' },
      'lib-2': { key: 'LIB-2', project: 'lib', kind: 'bug', title: 'Bridge fails on Safari', status: 'Not started', owner: 'Ravi Member', owners: ['Ravi Member'], priority: 'Critical', parent: 'lib-1', sprint: 'sp-1' },
      'lib-3': { key: 'LIB-3', project: 'lib', kind: 'task', title: 'Old task', status: 'Done', owner: '', owners: [], priority: 'Normal' },
    },
  },
});
const setup = () => { const store = seed(); const helm = createHelm(store, { appUrl: 'https://helm.example', now: () => new Date('2026-12-17T10:00:00Z') }); return { store, helm }; };
const as = (userId, via = 'claude') => ({ userId, via });

test('finding items: open only by default, filters, and links', async () => {
  const { helm } = setup();
  const r = await helm.findItems(as(M), {});
  assert.deepEqual(r.items.map((i) => i.key), ['LIB-2', 'LIB-1']);
  assert.equal(r.items[0].url, 'https://helm.example/#i-lib-2');
  assert.deepEqual((await helm.findItems(as(M), { assignee: 'me' })).items.map((i) => i.key), ['LIB-2']);
  assert.deepEqual((await helm.findItems(as(M), { text: 'safari' })).items.map((i) => i.key), ['LIB-2']);
  assert.deepEqual((await helm.findItems(as(M), { sprint: 'active' })).items.map((i) => i.key), ['LIB-2']);
  assert.equal((await helm.findItems(as(M), { status: 'done' })).items[0].key, 'LIB-3');
  assert.equal((await helm.findItems(as(M), { assignee: 'none', open_only: false })).items[0].key, 'LIB-3');
});

test('creating: next key, defaults, assignee by first name or alias, audit source', async () => {
  const { helm, store } = setup();
  const it = await helm.createItem(as(M, 'slack'), { title: 'Fix login', type: 'bug', assignee: 'Asha', priority: 'high', sprint: 'active', parent: 'LIB-1' });
  assert.equal(it.key, 'LIB-4');
  assert.equal(it.assignee, 'Asha Admin');
  assert.equal(it.priority, 'High');
  assert.equal(it.parent, 'LIB-1 Wallet launch');
  const saved = await store.get('issues', 'lib-4');
  assert.equal(saved.reporter, 'Ravi Member');
  assert.equal(saved.status, 'Not started');
  assert.equal(saved.createdBy, M);
  assert.deepEqual(store.log.at(-1), { userId: M, via: 'slack', coll: 'issues', id: 'lib-4' });
  assert.equal((await helm.createItem(as(M), { title: 'x', assignee: 'RK' })).assignee, 'Ravi Member');
  const t = await helm.createItem(as(M), { title: 'In other space', space: 'TST' });
  assert.equal(t.key, 'TST-1');
  assert.equal(t.status, 'To do');
});

test('creating skips a key someone else just took', async () => {
  const { helm, store } = setup();
  const real = store.save.bind(store);
  let first = true;
  store.save = async (...a) => { if (first && a[2] === 'issues') { first = false; await real(G === 0 ? null : A, 'x', 'issues', 'lib-4', { key: 'LIB-4' }, true); } return real(...a); };
  const it = await helm.createItem(as(M), { title: 'Race' });
  assert.equal(it.key, 'LIB-5');
});

test('unclear names and bad values give clear messages', async () => {
  const { helm } = setup();
  await assert.rejects(helm.createItem(as(M), { title: 'x', assignee: 'Ravi' }), /matches Ravi Member, Ravi Kumar/);
  await assert.rejects(helm.createItem(as(M), { title: 'x', assignee: 'Zed' }), /no one called "Zed"/);
  await assert.rejects(helm.updateItem(as(M), { key: 'LIB-2', status: 'Flying' }), /isn't a status/);
  await assert.rejects(helm.updateItem(as(M), { key: 'LIB-99', status: 'Done' }), /no item LIB-99/);
  await assert.rejects(helm.createItem(as(M), { title: 'x', due: '17/12/2026' }), /YYYY-MM-DD/);
  await assert.rejects(helm.createItem(as(M), { title: 'x', space: 'NOPE' }), /no workspace/);
  await assert.rejects(helm.updateItem(as(M), { key: 'LIB-1', parent: 'LIB-1' }), /own parent/);
});

test('updating keeps history and the completed date, like the app', async () => {
  const { helm, store } = setup();
  const it = await helm.updateItem(as(M), { key: 'lib-2', status: 'done', assignee: 'me' });
  assert.equal(it.status, 'Done');
  const s = await store.get('issues', 'lib-2');
  assert.equal(s.completedOn, '2026-12-17');
  assert.deepEqual(s.history.map((h) => [h.f, h.from, h.to, h.by]), [['status', 'Not started', 'Done', M], ['owner', 'Ravi Member', 'Ravi Member', M]].filter((x) => x[1] !== x[2]));
  await helm.updateItem(as(M), { key: 'LIB-2', status: 'In progress' });
  assert.equal((await store.get('issues', 'lib-2')).completedOn, null);
});

test('roles: viewers read only, disabled and unknown people are refused', async () => {
  const { helm } = setup();
  assert.equal((await helm.findItems(as(V), {})).total, 2);
  await assert.rejects(helm.createItem(as(V), { title: 'x' }), /view-only/);
  await assert.rejects(helm.updateItem(as(V), { key: 'LIB-2', status: 'Done' }), /view-only/);
  await assert.rejects(helm.findItems(as(G), {}), /active LCX Helm account/);
  await assert.rejects(helm.findItems(as('nobody'), {}), /active LCX Helm account/);
});

test('comments pick up @mentions and show on the item', async () => {
  const { helm } = setup();
  const c = await helm.addComment(as(M), { key: 'LIB-2', text: 'Can you check this @Asha Admin?' });
  assert.deepEqual(c.mentions, ['Asha Admin']);
  const it = await helm.getItem(as(A), { key: 'LIB-2' });
  assert.equal(it.comments[0].by, 'Ravi Member');
  assert.equal(it.description, '');
});

test('Claude connector speaks MCP: initialize, list tools, call a tool, report errors', async () => {
  const { helm } = setup();
  const ctx = as(M);
  const init = await handleMcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, { helm, ctx });
  assert.equal(init.json.result.protocolVersion, '2025-06-18');
  assert.equal(init.json.result.serverInfo.name, 'lcx-helm');
  assert.equal((await handleMcp({ jsonrpc: '2.0', method: 'notifications/initialized' }, { helm, ctx })).status, 202);
  const list = await handleMcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { helm, ctx });
  const names = list.json.result.tools.map((t) => t.name);
  for (const n of ['find_items', 'get_item', 'create_item', 'update_item', 'add_comment', 'list_people', 'list_workspaces', 'list_sprints', 'whoami']) assert.ok(names.includes(n), n);
  assert.equal(list.json.result.tools.find((t) => t.name === 'find_items').annotations.readOnlyHint, true);
  const call = await handleMcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'create_item', arguments: { title: 'From Claude', assignee: 'Asha' } } }, { helm, ctx });
  assert.equal(call.json.result.structuredContent.key, 'LIB-4');
  const bad = await handleMcp({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_item', arguments: { key: 'LIB-404' } } }, { helm, ctx });
  assert.equal(bad.json.result.isError, true);
  assert.match(bad.json.result.content[0].text, /no item LIB-404/);
  const viewer = await handleMcp({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'update_item', arguments: { key: 'LIB-2', status: 'Done' } } }, { helm, ctx: as(V) });
  assert.equal(viewer.json.result.isError, true);
  assert.equal((await handleMcp({ jsonrpc: '2.0', id: 6, method: 'nope' }, { helm, ctx })).json.error.code, -32601);
});

test('Slack requests are checked: right secret, not too old', async () => {
  const body = 'token=x&text=hello';
  const ts = '1765965600';
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('shh'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = 'v0=' + Buffer.from(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`v0:${ts}:${body}`))).toString('hex');
  assert.equal(await verifySlack('shh', ts, sig, body, 1765965600), true);
  assert.equal(await verifySlack('wrong', ts, sig, body, 1765965600), false);
  assert.equal(await verifySlack('shh', ts, sig, body + 'x', 1765965600), false);
  assert.equal(await verifySlack('shh', ts, sig, body, 1765965600 + 3600), false);
});

test('/helm command words', () => {
  assert.deepEqual(parseCommand('bug Login fails on Safari <@U123|ravi> #LIB !high due:2027-01-15 under:LIB-1'),
    { action: 'create', type: 'bug', slackUsers: ['U123'], space: 'LIB', priority: 'High', due: '2027-01-15', parent: 'LIB-1', title: 'Login fails on Safari' });
  assert.equal(parseCommand('create story Onboarding copy').type, 'story');
  assert.deepEqual(parseCommand('assign lib-12 <@U9>'), { action: 'assign', key: 'LIB-12', slackUsers: ['U9'], assignee: '' });
  assert.equal(parseCommand('assign LIB-12 to me').assignee, 'me');
  assert.deepEqual(parseCommand('move LIB-12 to In review'), { action: 'move', key: 'LIB-12', status: 'In review' });
  assert.deepEqual(parseCommand('LIB-7'), { action: 'show', key: 'LIB-7' });
  assert.equal(parseCommand('mine').action, 'mine');
  assert.equal(parseCommand('').action, 'help');
  assert.deepEqual(parseCommand("what's blocking the launch?"), { action: 'ask', text: "what's blocking the launch?" });
  assert.equal(itemIdFromUrl('https://helm.example/#i-lib-12'), 'lib-12');
});

test('Slack commands act as the person, with Slack mentions mapped by email', async () => {
  const { helm, store } = setup();
  const who = await helm.me(as(M, 'slack'));
  const deps = { helm, ctx: as(M, 'slack'), who, channel: 'C1', emailOfSlackUser: async (id) => ({ U1: 'asha@example.com', U2: 'stranger@example.com' }[id]), connect: async () => {}, ask: null };
  const c = await runCommand(parseCommand('bug Bridge timeout <@U1> !critical'), deps);
  assert.equal(c.response_type, 'in_channel');
  assert.match(c.text, /Ravi Member created <https:\/\/helm\.example\/#i-lib-4\|LIB-4> Bridge timeout/);
  assert.equal((await store.get('issues', 'lib-4')).owner, 'Asha Admin');
  assert.match((await runCommand(parseCommand('assign LIB-4 <@U2>'), deps)).text, /isn't in the LCX Helm team list/);
  assert.match((await runCommand(parseCommand('move LIB-4 doing'), deps)).text, /⚠️|isn't a status/);
  assert.match((await runCommand(parseCommand('move LIB-4 in review'), deps)).text, /moved .* to \*In review\*/);
  assert.match((await runCommand(parseCommand('mine'), deps)).text, /LIB-2/);
  assert.match((await runCommand(parseCommand('connect LIB'), deps)).text, /Only LCX Helm admins/);
  assert.match((await runCommand(parseCommand('tell me a joke'), deps)).text, /didn't recognise/);
  const vdeps = { ...deps, ctx: as(V, 'slack'), who: await helm.me(as(V)) };
  assert.match((await runCommand(parseCommand('task Something'), vdeps)).text, /view-only/);
});

test('admins connect a channel to a workspace', async () => {
  const { helm } = setup();
  let saved;
  const deps = { helm, ctx: as(A, 'slack'), who: await helm.me(as(A)), channel: 'C42', emailOfSlackUser: async () => null, connect: async (p, c) => { saved = [p, c]; }, ask: null };
  assert.match((await runCommand(parseCommand('connect TST'), deps)).text, /Test Space/);
  assert.deepEqual(saved, ['tst', 'C42']);
});

test('notifications: who hears about what', async () => {
  const { helm } = setup();
  const w = await helm.load();
  const by = M;
  const plan = (events, via) => planNotifications({ events, by, via }, w, { lib: 'CLIB' }, 'https://helm.example');
  // assigning Asha: she gets a DM, the actor doesn't
  let p = plan([{ op: 'update', coll: 'issues', id: 'lib-2', old: { key: 'LIB-2', title: 'Bridge', status: 'Not started', owners: ['Ravi Member'], project: 'lib' }, new: { key: 'LIB-2', title: 'Bridge', status: 'Not started', owners: ['Asha Admin'], project: 'lib' } }], 'slack');
  assert.deepEqual(p.map((x) => x.email || x.channel), ['asha@example.com']);
  assert.match(p[0].text, /Ravi Member assigned you <https:\/\/helm\.example\/#i-lib-2\|LIB-2> Bridge \(from Slack\)/);
  // status change: channel post plus the owner
  p = plan([{ op: 'update', coll: 'issues', id: 'lib-2', old: { key: 'LIB-2', title: 'Bridge', status: 'Not started', owners: ['Asha Admin'], project: 'lib' }, new: { key: 'LIB-2', title: 'Bridge', status: 'Done', owners: ['Asha Admin'], project: 'lib' } }]);
  assert.deepEqual(p.map((x) => x.email || x.channel), ['CLIB', 'asha@example.com']);
  assert.match(p[0].text, /^✅ Ravi Member moved/);
  // a space with no channel: no channel post
  p = plan([{ op: 'insert', coll: 'issues', id: 'tst-1', new: { key: 'TST-1', title: 'x', status: 'To do', owners: [], project: 'tst' } }]);
  assert.equal(p.length, 0);
  // comment mention
  p = plan([{ op: 'insert', coll: 'comments', id: 'c1', new: { issue: 'lib-1', text: 'look @Vera Viewer', mentions: ['Vera Viewer'] } }]);
  assert.deepEqual(p.map((x) => x.email), ['vera@example.com', 'asha@example.com']);
  // release shipped
  p = plan([{ op: 'update', coll: 'projects', id: 'lib', old: { versions: [{ name: 'v2' }] }, new: { name: 'LCX Liberty', versions: [{ name: 'v2', released: true }] } }]);
  assert.match(p[0].text, /🚀 \*v2\* was released in LCX Liberty/);
});

test('@Helm questions: Claude uses the tools as the person asking', async () => {
  const { helm } = setup();
  const calls = [];
  const replies = [
    { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'find_items', input: { assignee: 'me' } }] },
    { stop_reason: 'end_turn', content: [{ type: 'text', text: 'You have 1 open item: LIB-2.' }] },
  ];
  const fetchFn = async (url, init) => { calls.push(JSON.parse(init.body)); return { ok: true, json: async () => replies.shift() }; };
  const who = await helm.me(as(M));
  const text = await askClaude({ apiKey: 'k', model: 'm', helm, ctx: as(M, 'slack'), who, question: 'what is on my plate?', today: '2026-12-17', fetchFn });
  assert.equal(text, 'You have 1 open item: LIB-2.');
  assert.match(calls[0].system, /Ravi Member/);
  const result = calls[1].messages.at(-1).content[0];
  assert.equal(result.type, 'tool_result');
  assert.match(result.content, /LIB-2/);
});

// LCX Helm Slack app: /helm command, @Helm questions and DMs, and link previews.
// People are matched to their LCX Helm account by their Slack email, and every change runs as them.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHelm, HelmError } from '../_shared/helm.js';
import { supabaseStore } from '../_shared/store.js';
import { verifySlack, parseCommand, itemCard, itemIdFromUrl, HELP } from '../_shared/slack.js';
import { runCommand } from '../_shared/slack-commands.js';
import { askClaude } from '../_shared/ai.js';
import { slackApi } from '../_shared/slack-api.js';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const store = supabaseStore(admin);
const helm = createHelm(store, { appUrl: Deno.env.get('HELM_APP_URL') || '' });
const SECRET = Deno.env.get('SLACK_SIGNING_SECRET') || '';
const slack = slackApi(Deno.env.get('SLACK_BOT_TOKEN') || '');
const AI_KEY = Deno.env.get('ANTHROPIC_API_KEY') || '';
const AI_MODEL = Deno.env.get('ANTHROPIC_MODEL') || 'claude-sonnet-5-5';

// keep working after Slack gets its quick "OK" (Slack wants an answer within 3 seconds)
const later = (p: Promise<unknown>) => {
  const run = p.catch((e) => console.error('helm-slack:', e));
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil?.(run);
};

// make sure the database knows where to send changes (once per start)
let notifySet = false;
async function ensureNotifyUrl() {
  if (notifySet) return;
  await admin.from('helm_settings').upsert({ key: 'notify_url', value: `${SB_URL}/functions/v1/helm-notify` });
  notifySet = true;
}

// Slack person -> LCX Helm account, by email
const emailCache = new Map<string, string>();
async function emailOfSlackUser(id: string): Promise<string | null> {
  if (emailCache.has(id)) return emailCache.get(id)!;
  try {
    const r = await slack('users.info', { user: id });
    const e = r.user?.profile?.email || null;
    if (e) emailCache.set(id, e);
    return e;
  } catch { return null; }
}
async function identify(slackUser: string) {
  const { data: link } = await admin.from('slack_users').select('user_id,email').eq('slack_user', slackUser).maybeSingle();
  let userId = link?.user_id as string | undefined;
  let email = link?.email as string | undefined;
  if (!userId) {
    email = (await emailOfSlackUser(slackUser)) || undefined;
    if (!email) throw new HelmError('I couldn\'t read your Slack email, so I can\'t match you to an LCX Helm account.');
    const { data: m } = await admin.from('members').select('user_id').ilike('email', email).eq('active', true).maybeSingle();
    if (!m) throw new HelmError(`${email} doesn't have an LCX Helm account. Ask an LCX Helm admin to invite that email.`);
    userId = m.user_id;
    await admin.from('slack_users').upsert({ slack_user: slackUser, user_id: userId, email });
  }
  const ctx = { userId: userId!, via: 'slack' };
  const who = await helm.me(ctx);   // also checks the account is still active
  return { ctx, who };
}

async function connect(projectId: string, channel: string | null, actor: string) {
  const cur = (await store.get('meta', 'slack')) || { channels: {} };
  const channels = { ...(cur.channels || {}) };
  if (channel) channels[projectId] = channel; else delete channels[projectId];
  await store.save(actor, 'slack', 'meta', 'slack', { ...cur, channels }, false);
}

function asker(ctx: { userId: string; via: string }, who: { name: string; role: string }) {
  if (!AI_KEY) return null;
  return (text: string) => askClaude({ apiKey: AI_KEY, model: AI_MODEL, helm, ctx, who, question: text, today: new Date().toISOString().slice(0, 10) });
}

async function reply(responseUrl: string, msg: Record<string, unknown>) {
  await fetch(responseUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(msg) });
}

async function slash(p: URLSearchParams) {
  const responseUrl = p.get('response_url')!;
  try {
    const { ctx, who } = await identify(p.get('user_id')!);
    const msg = await runCommand(parseCommand(p.get('text') || ''), {
      helm, ctx, who, channel: p.get('channel_id'), emailOfSlackUser,
      connect: (pid: string, ch: string | null) => connect(pid, ch, ctx.userId), ask: asker(ctx, who),
    });
    await reply(responseUrl, msg);
  } catch (e) {
    await reply(responseUrl, { response_type: 'ephemeral', text: e instanceof HelmError ? `⚠️ ${e.message}` : 'Something went wrong in LCX Helm. Try again in a minute.' });
    if (!(e instanceof HelmError)) throw e;
  }
}

// @Helm in a channel, or a direct message to the app
async function conversation(ev: Record<string, string>) {
  const thread = ev.thread_ts || ev.ts;
  const say = (text: string, blocks?: unknown) => slack('chat.postMessage', { channel: ev.channel, thread_ts: ev.channel_type === 'im' ? undefined : thread, text, blocks });
  try {
    const { ctx, who } = await identify(ev.user);
    const text = String(ev.text || '').replace(/<@[UW][A-Z0-9]+>/, '').trim();
    const cmd = parseCommand(text);
    const deps = { helm, ctx, who, channel: ev.channel, emailOfSlackUser, connect: (pid: string, ch: string | null) => connect(pid, ch, ctx.userId), ask: asker(ctx, who) };
    if (cmd.action === 'ask' && !AI_KEY) return say(`I can do commands here (like \`LIB-12\` or \`assign LIB-12 @rahul\`). Plain-word questions are switched off until an admin adds a Claude API key.\n\n${HELP}`);
    const msg = await runCommand(cmd, deps);
    await say(String(msg.text), (msg as { blocks?: unknown }).blocks);
  } catch (e) {
    await say(e instanceof HelmError ? `⚠️ ${e.message}` : 'Something went wrong in LCX Helm. Try again in a minute.');
    if (!(e instanceof HelmError)) throw e;
  }
}

// a Helm link pasted in Slack shows the item's title, status and owner
async function unfurl(ev: Record<string, unknown>) {
  let ctx;
  try { ({ ctx } = await identify(String(ev.user))); } catch { return; }   // only for people with an account
  const unfurls: Record<string, unknown> = {};
  for (const l of (ev.links as { url: string }[]) || []) {
    const id = itemIdFromUrl(l.url);
    if (!id) continue;
    try { unfurls[l.url] = { blocks: itemCard(await helm.getItem(ctx, { key: id })) }; } catch { /* not an item */ }
  }
  if (Object.keys(unfurls).length) {
    await slack('chat.unfurl', ev.unfurl_id ? { unfurl_id: ev.unfurl_id, source: ev.source, unfurls } : { channel: ev.channel, ts: ev.message_ts, unfurls });
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('LCX Helm Slack app is running.', { status: 200 });
  const raw = await req.text();
  if (!(await verifySlack(SECRET, req.headers.get('x-slack-request-timestamp'), req.headers.get('x-slack-signature'), raw))) {
    return new Response('Not from Slack', { status: 401 });
  }
  later(ensureNotifyUrl());

  if ((req.headers.get('content-type') || '').includes('application/x-www-form-urlencoded')) {
    const p = new URLSearchParams(raw);
    if (p.get('command')) { later(slash(p)); return new Response('', { status: 200 }); }
    return new Response('', { status: 200 });
  }

  const body = JSON.parse(raw);
  if (body.type === 'url_verification') return new Response(body.challenge, { headers: { 'content-type': 'text/plain' } });
  if (req.headers.get('x-slack-retry-num')) return new Response('', { status: 200 });   // already handling it
  const ev = body.event || {};
  if (body.type === 'event_callback' && !ev.bot_id && !ev.subtype) {
    if (ev.type === 'link_shared') later(unfurl(ev));
    else if (ev.type === 'app_mention' || (ev.type === 'message' && ev.channel_type === 'im')) later(conversation(ev));
  }
  return new Response('', { status: 200 });
});

// Sends LCX Helm changes to Slack: DMs when you're assigned, mentioned or your item moves,
// and channel posts for new items, status changes and releases in connected workspaces.
// Called by the database (see supabase/migrations/0002_connectors.sql), never by people.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHelm } from '../_shared/helm.js';
import { supabaseStore } from '../_shared/store.js';
import { planNotifications } from '../_shared/slack.js';
import { slackApi } from '../_shared/slack-api.js';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const store = supabaseStore(admin);
const APP = Deno.env.get('HELM_APP_URL') || '';
const helm = createHelm(store, { appUrl: APP });
const TOKEN = Deno.env.get('SLACK_BOT_TOKEN') || '';
const slack = slackApi(TOKEN);

let secret = '';
async function expected() {
  if (!secret) {
    const { data } = await admin.from('helm_settings').select('value').eq('key', 'notify_secret').maybeSingle();
    secret = data?.value || '';
  }
  return secret;
}

async function slackUserFor(email: string): Promise<string | null> {
  const { data } = await admin.from('slack_users').select('slack_user').ilike('email', email).limit(1).maybeSingle();
  if (data?.slack_user) return data.slack_user;
  try { return (await slack('users.lookupByEmail', { email })).user?.id || null; } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('', { status: 405 });
  const got = req.headers.get('x-helm-secret') || '';
  const want = await expected();
  if (!want || got !== want) return new Response('Forbidden', { status: 403 });
  if (!TOKEN) return new Response('Slack not set up', { status: 200 });

  const payload = await req.json();
  const w = await helm.load();
  const channels = ((await store.get('meta', 'slack')) || {}).channels || {};
  const msgs = planNotifications(payload, w, channels, APP);
  let sent = 0;
  for (const m of msgs) {
    try {
      const channel = m.channel || (await slackUserFor(m.email!));
      if (!channel) continue;
      await slack('chat.postMessage', { channel, text: m.text, unfurl_links: false });
      sent++;
    } catch (e) { console.error('helm-notify:', e); }
  }
  return new Response(JSON.stringify({ sent }), { headers: { 'content-type': 'application/json' } });
});

// LCX Helm connector for Claude (remote MCP server).
// Add it in Claude as a custom connector with this function's URL. Each person signs in
// with their own LCX Helm account (password + two-factor) and approves access once.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHelm } from '../_shared/helm.js';
import { supabaseStore } from '../_shared/store.js';
import { handleMcp } from '../_shared/mcp.js';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const helm = createHelm(supabaseStore(admin), { appUrl: Deno.env.get('HELM_APP_URL') || '' });
const RESOURCE = Deno.env.get('HELM_MCP_URL') || `${SB_URL}/functions/v1/helm-mcp`;
const META = `${RESOURCE}/.well-known/oauth-protected-resource`;
const VERSION = Deno.env.get('HELM_VERSION') || '1.0.0';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id',
  'access-control-expose-headers': 'www-authenticate, mcp-session-id',
};
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...CORS, ...extra } });
const challenge = (error?: string) => ({
  'www-authenticate': `Bearer resource_metadata="${META}"${error ? `, error="${error}"` : ''}`,
});

// the token's claims (already checked by Supabase Auth below)
function claims(token: string): Record<string, unknown> {
  try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return {}; }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  // tells Claude where people sign in (Supabase Auth's OAuth server)
  if (url.pathname.endsWith('/.well-known/oauth-protected-resource')) {
    return json({ resource: RESOURCE, authorization_servers: [`${SB_URL}/auth/v1`], bearer_methods_supported: ['header'], resource_name: 'LCX Helm' });
  }
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405, { allow: 'POST, OPTIONS' });

  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Sign in to LCX Helm to use this connector' }, 401, challenge());
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return json({ error: 'Your LCX Helm sign-in has expired' }, 401, challenge('invalid_token'));
  // only tokens from the connector sign-in (which needs two-factor) or a two-factor session
  const c = claims(token);
  if (!c.client_id && c.aal !== 'aal2') return json({ error: 'Connect through the LCX Helm connector sign-in' }, 403, challenge('insufficient_scope'));

  let body: unknown;
  try { body = await req.json(); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400); }
  const res = await handleMcp(body, { helm, ctx: { userId: data.user.id, via: 'claude' }, version: VERSION });
  return res.status === 202 ? new Response(null, { status: 202, headers: CORS }) : json(res.json, res.status);
});

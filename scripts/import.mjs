// Moves data into the new LCX Helm, and invites the first admins.
//
//   node scripts/import.mjs data/lcx-helm-export-2026-12-20.json --admins vikash@lcx.com,anurag@lcx.com
//
// Reads SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY and SITE_URL from the
// environment or from .env.local. Run it on your own computer. Safe to run again: records are
// replaced, not duplicated, and people who already have an account are skipped.
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

for (const f of ['.env.local', '.env']) {
  if (!fs.existsSync(f)) continue;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const URL_ = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SITE = process.env.SITE_URL || '';
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && a.endsWith('.json'));
const adminsArg = args[args.indexOf('--admins') + 1];
const admins = args.includes('--admins') && adminsArg ? adminsArg.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : [];

if (!URL_ || !SERVICE) { console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first (see .env.example).'); process.exit(1); }
if (!file && !admins.length) { console.error('Usage: node scripts/import.mjs <export.json> [--admins a@lcx.com,b@lcx.com]'); process.exit(1); }

const sb = createClient(URL_, SERVICE, { auth: { persistSession: false } });

let team = [];
if (file) {
  const exp = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (exp.format !== 'lcx-helm-export') { console.error('That file is not an LCX Helm export.'); process.exit(1); }
  console.log(`Export from ${exp.exportedAt}: ${exp.docs.length} records, ${Object.keys(exp.files || {}).length} files`);

  // attached files: upload, then point work items at the new copies
  const moved = {};
  for (const [oldId, f] of Object.entries(exp.files || {})) {
    const path = 'imported/' + oldId.replace(/[^\w.\-]+/g, '_');
    const { error } = await sb.storage.from('attachments').upload(path, Buffer.from(f.base64, 'base64'), { contentType: f.type || 'application/octet-stream', upsert: true });
    if (error) console.warn(`  could not upload a file (${oldId}): ${error.message}`); else moved[oldId] = path;
  }
  for (const d of exp.docs) {
    if (d.coll === 'issues' && Array.isArray(d.data.attachments)) {
      d.data.attachments = d.data.attachments.map((a) => (moved[a.id] ? { ...a, id: moved[a.id] } : a));
    }
  }
  // names of people who signed in on claude.ai, so old comments still show who wrote them
  for (const [id, name] of Object.entries(exp.names || {})) {
    if (!exp.docs.some((d) => d.coll === 'userlinks' && d.id === id)) exp.docs.push({ coll: 'userlinks', id, data: { name } });
  }

  // "merge" entries add to a record that already exists (see src/platform.js mergeData)
  const empty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
  const mergeData = (cur, add, opt) => { const out = { ...cur }; for (const [k, v] of Object.entries(add)) { const by = opt.unionBy && opt.unionBy[k];
    if (by && Array.isArray(cur[k]) && Array.isArray(v)) out[k] = [...cur[k].filter((x) => !v.some((y) => y[by] === x[by])), ...v];
    else if (opt.fill && !empty(cur[k])) continue; else out[k] = v; } return out; };
  const rows = [];
  for (const d of exp.docs) {
    if (d.mode !== 'merge') { rows.push(d); continue; }
    const { data: cur } = await sb.from('docs').select('data').eq('coll', d.coll).eq('id', String(d.id)).maybeSingle();
    if (!cur) { if (d.ifMissing !== 'skip') rows.push(d); continue; }
    rows.push({ coll: d.coll, id: d.id, data: mergeData(cur.data || {}, d.data, d) });
  }
  exp.docs = rows;
  for (let i = 0; i < exp.docs.length; i += 500) {
    const batch = exp.docs.slice(i, i + 500).map((d) => ({ coll: d.coll, id: String(d.id), data: d.data }));
    const { error } = await sb.from('docs').upsert(batch);
    if (error) { console.error('Import stopped: ' + error.message); process.exit(1); }
    console.log(`  saved ${Math.min(i + 500, exp.docs.length)} of ${exp.docs.length}`);
  }
  team = exp.docs.find((d) => d.coll === 'meta' && d.id === 'team')?.data?.members || [];
  console.log(`Imported. ${Object.keys(moved).length} files copied.`);
}

if (admins.length) {
  if (!team.length) {
    const { data } = await sb.from('docs').select('data').eq('coll', 'meta').eq('id', 'team').maybeSingle();
    team = data?.data?.members || [];
  }
  for (const email of admins) {
    const { data: has } = await sb.from('members').select('user_id').eq('email', email).maybeSingle();
    if (has) { console.log(`  ${email} already has an account`); continue; }
    const name = team.find((m) => (m.email || '').toLowerCase() === email)?.name || email.split('@')[0];
    const { data, error } = await sb.auth.admin.inviteUserByEmail(email, { redirectTo: SITE ? `${SITE}/?flow=invite` : undefined, data: { name } });
    if (error) { console.error(`  could not invite ${email}: ${error.message}`); continue; }
    const { error: e2 } = await sb.from('members').insert({ user_id: data.user.id, email, name, role: 'admin', active: true });
    console.log(e2 ? `  invited ${email} but could not add the account: ${e2.message}` : `  invited ${name} <${email}> as admin`);
  }
}

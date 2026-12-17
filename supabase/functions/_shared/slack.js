// Slack helpers: request checks, the /helm command, messages and notification rules.
// No imports, so it runs in Deno (Edge Functions) and Node (tests).

// ---------- checking a request really came from Slack ----------
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function verifySlack(secret, timestamp, signature, rawBody, nowSec = Math.floor(Date.now() / 1000)) {
  if (!secret || !timestamp || !signature) return false;
  if (Math.abs(nowSec - Number(timestamp)) > 300) return false;          // older than 5 minutes: replay
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = 'v0=' + hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`v0:${timestamp}:${rawBody}`)));
  if (mac.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < mac.length; i++) diff |= mac.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

// ---------- /helm command ----------
const KEY = /^[A-Za-z][A-Za-z0-9]{0,9}-\d+$/;
const TYPES = ['bug', 'task', 'story', 'epic', 'subtask'];
const PRIS = { critical: 'Critical', high: 'High', normal: 'Normal', medium: 'Normal', low: 'Low' };
export const slackMentions = (s) => [...String(s).matchAll(/<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/g)].map((m) => m[1]);
const dropMentions = (s) => String(s).replace(/<@[UW][A-Z0-9]+(?:\|[^>]*)?>/g, ' ');
const tidy = (s) => s.replace(/\s+/g, ' ').trim();

export function parseCommand(text) {
  const raw = tidy(String(text || ''));
  const [w0 = '', ...rest] = raw.split(' ');
  const verb = w0.toLowerCase();
  const tail = rest.join(' ');
  if (!raw || verb === 'help' || verb === '?') return { action: 'help' };
  if (KEY.test(w0)) return { action: 'show', key: w0.toUpperCase() };
  if (verb === 'show' || verb === 'view' || verb === 'open') return { action: 'show', key: (rest[0] || '').toUpperCase() };
  if (['mine', 'my', 'me', 'my-items', 'todo'].includes(verb)) return { action: 'mine', space: rest[0] && /^[A-Za-z]{1,10}$/.test(rest[0]) ? rest[0] : '' };
  if (verb === 'find' || verb === 'search') return { action: 'find', text: tail };
  if (verb === 'connect' || verb === 'disconnect') return { action: verb, space: rest[0] || '' };
  if (verb === 'assign') {
    const key = (rest[0] || '').toUpperCase();
    const who = slackMentions(tail);
    const words = tidy(dropMentions(rest.slice(1).join(' '))).replace(/^to\s+/i, '');
    return { action: 'assign', key, slackUsers: who, assignee: words };
  }
  if (['move', 'status', 'set'].includes(verb)) {
    return { action: 'move', key: (rest[0] || '').toUpperCase(), status: tidy(rest.slice(1).join(' ').replace(/^to\s+/i, '')) };
  }
  if (verb === 'comment' || verb === 'note') return { action: 'comment', key: (rest[0] || '').toUpperCase(), text: rest.slice(1).join(' ') };
  if (verb === 'create' || verb === 'new' || verb === 'add' || TYPES.includes(verb)) {
    let body = verb === 'create' || verb === 'new' || verb === 'add' ? tail : tail;
    const out = { action: 'create', type: TYPES.includes(verb) ? verb : '' };
    if (!out.type) { const [f, ...r] = body.split(' '); if (TYPES.includes(f.toLowerCase())) { out.type = f.toLowerCase(); body = r.join(' '); } }
    out.slackUsers = slackMentions(body);
    body = dropMentions(body);
    body = body.replace(/(^|\s)#([A-Za-z][A-Za-z0-9]{0,9})(?=\s|$)/, (_, s, k) => { out.space = k; return s; });
    body = body.replace(/(^|\s)!(critical|high|normal|medium|low)(?=\s|$)/i, (_, s, p) => { out.priority = PRIS[p.toLowerCase()]; return s; });
    body = body.replace(/(^|\s)due:(\d{4}-\d{2}-\d{2})(?=\s|$)/i, (_, s, d) => { out.due = d; return s; });
    body = body.replace(/(^|\s)under:([A-Za-z][A-Za-z0-9]{0,9}-\d+)(?=\s|$)/i, (_, s, k) => { out.parent = k.toUpperCase(); return s; });
    out.title = tidy(body);
    return out;
  }
  return { action: 'ask', text: raw };
}

export const HELP = [
  '*LCX Helm in Slack*',
  '`/helm bug Login fails on Safari @rahul #LIB !high due:2027-01-15` creates an item (also `task`, `story`, `epic`, or `create`)',
  '`/helm assign LIB-12 @rahul` (or `me`, or `none`)',
  '`/helm move LIB-12 In review`',
  '`/helm comment LIB-12 Looks good, shipping today`',
  '`/helm LIB-12` shows an item · `/helm mine` your open items · `/helm find wallet bridge`',
  '`/helm what is blocking the Liberty launch?` asks in plain words',
  'Admins: `/helm connect LIB` in a channel to post that workspace\'s updates there.',
].join('\n');

// ---------- messages ----------
export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const link = (it) => (it.url ? `<${it.url}|${esc(it.key)}>` : esc(it.key));
export const itemLine = (it) => `${link(it)} ${esc(it.title)} · _${esc(it.status)}_ · ${esc(it.assignee)}${it.priority && it.priority !== 'Normal' ? ` · ${esc(it.priority)}` : ''}${it.due ? ` · due ${it.due}` : ''}`;

export function itemCard(it) {
  const facts = [['Status', it.status], ['Assignee', it.assignee], ['Priority', it.priority], ['Type', it.type], ['Workspace', it.space],
    ['Due', it.due], ['Sprint', it.sprint], ['Points', it.points], ['Epic', it.parent], ['Release', it.release]].filter(([, v]) => v != null && v !== '');
  return [
    { type: 'section', text: { type: 'mrkdwn', text: `*${link(it)}  ${esc(it.title)}*` } },
    { type: 'section', fields: facts.slice(0, 10).map(([k, v]) => ({ type: 'mrkdwn', text: `*${k}*\n${esc(v)}` })) },
    ...(it.description ? [{ type: 'context', elements: [{ type: 'mrkdwn', text: esc(String(it.description).slice(0, 280)) }] }] : []),
  ];
}

export function itemListText(res, heading) {
  if (!res.items.length) return `${heading}: nothing found.`;
  return `${heading} (${res.total}${res.total > res.shown ? `, showing ${res.shown}` : ''}):\n` + res.items.map((it) => '• ' + itemLine(it)).join('\n');
}

// Pull Helm item ids out of a link: https://helm.example/#i-lib-12 or /i/lib-12
export function itemIdFromUrl(u) {
  const m = String(u).match(/#i-([A-Za-z0-9_-]+)/) || String(u).match(/\/i\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

// ---------- who to tell about a change ----------
// payload: { events: [{op, coll, id, new, old}], by, via }   (from the database trigger)
// w:       { members, team, projects, issues }   (helm.load())
// channels: { projectId: slackChannelId }
// Returns [{ email, text } | { channel, text }]
export function planNotifications(payload, w, channels = {}, appUrl = '') {
  const out = [];
  const actor = w.members.find((m) => m.user_id === payload.by);
  const actorName = actor?.name || 'Someone';
  const via = payload.via === 'slack' ? ' (from Slack)' : payload.via === 'claude' ? ' (with Claude)' : '';
  const emailOf = (name) => {
    const n = String(name || '').toLowerCase();
    const t = w.team.find((m) => m.name.toLowerCase() === n || (m.aliases || []).some((a) => a.toLowerCase() === n));
    return t?.email || w.members.find((m) => m.name.toLowerCase() === (t?.name || n).toLowerCase())?.email || null;
  };
  const isActor = (email) => !!email && !!actor && email.toLowerCase() === actor.email.toLowerCase();
  const url = (id) => (appUrl ? `${appUrl.replace(/\/+$/, '')}/#i-${id}` : '');
  const ref = (id, it) => { const u = url(id); return u ? `<${u}|${esc(it.key)}>` : esc(it.key); };
  const owners = (it) => (it?.owners?.length ? it.owners : String(it?.owner || '').split(/,|\//).map((s) => s.trim()).filter(Boolean));
  const dm = (name, text) => { const e = emailOf(name); if (e && !isActor(e) && !out.some((x) => x.email === e && x.text === text)) out.push({ email: e, text }); };
  const post = (projectId, text) => { const c = channels[projectId || 'lib']; if (c) out.push({ channel: c, text }); };

  for (const ev of payload.events || []) {
    const n = ev.new || {}, o = ev.old || {};
    if (ev.coll === 'issues') {
      const line = `${ref(ev.id, n)} ${esc(n.title)}`;
      if (ev.op === 'insert') {
        post(n.project, `🆕 ${actorName} created ${line}${owners(n).length ? ` for ${esc(owners(n).join(', '))}` : ''}${via}`);
        for (const p of owners(n)) dm(p, `📌 ${actorName} assigned you ${line}${via}`);
        continue;
      }
      const before = owners(o).map((x) => x.toLowerCase());
      for (const p of owners(n)) if (!before.includes(p.toLowerCase())) dm(p, `📌 ${actorName} assigned you ${line}${via}`);
      if (n.status !== o.status) {
        post(n.project, `${/done|closed|complete/i.test(n.status) ? '✅' : /block/i.test(n.status) ? '⛔' : '➡️'} ${actorName} moved ${line} to *${esc(n.status)}*${via}`);
        for (const p of owners(n)) dm(p, `${actorName} moved ${line} from ${esc(o.status || 'none')} to *${esc(n.status)}*${via}`);
      }
    } else if (ev.coll === 'comments' && ev.op === 'insert') {
      const it = w.issues.find((i) => i.id === n.issue);
      if (!it) continue;
      const line = `${ref(it.id, it)} ${esc(it.title)}`;
      const quote = '\n>' + esc(String(n.text || '').slice(0, 300)).replace(/\n/g, '\n>');
      for (const p of n.mentions || []) dm(p, `💬 ${actorName} mentioned you on ${line}${via}${quote}`);
      for (const p of owners(it)) if (!(n.mentions || []).includes(p)) dm(p, `💬 ${actorName} commented on ${line}${via}${quote}`);
    } else if (ev.coll === 'projects' && ev.op === 'update') {
      const was = new Set((o.versions || []).filter((v) => v.released).map((v) => v.name));
      for (const v of n.versions || []) if (v.released && !was.has(v.name)) post(ev.id, `🚀 *${esc(v.name)}* was released in ${esc(n.name || ev.id)}${v.desc ? `: ${esc(v.desc)}` : ''}`);
    }
  }
  return out;
}

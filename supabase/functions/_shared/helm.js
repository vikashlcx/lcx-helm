// LCX Helm actions shared by the Claude connector and the Slack app.
// Plain JavaScript with no imports, so it runs in Supabase Edge Functions (Deno) and in the Node tests.
//
// store: { all(coll), get(coll, id), save(userId, via, coll, id, data, insertOnly), members() }
// ctx:   { userId, via }  (via is 'claude' or 'slack', written to the audit log)

export const KINDS = { epic: 'Epic', story: 'Story', task: 'Task', bug: 'Bug', gate: 'Launch gate', subtask: 'Subtask' };
export const PRI = ['Critical', 'High', 'Normal', 'Low'];
const DEFST = [
  { id: 's1', name: 'Not started', cat: 'todo' }, { id: 's2', name: 'In progress', cat: 'doing' },
  { id: 's3', name: 'Blocked', cat: 'doing' }, { id: 's4', name: 'In review', cat: 'doing' }, { id: 's5', name: 'Done', cat: 'done' },
];
const DEFPROJ = { _id: 'lib', key: 'LIB', name: 'LCX Liberty', statuses: DEFST, versions: [] };
const TRACK = ['status', 'priority', 'owner', 'due', 'start', 'title', 'kind', 'sprint', 'parent', 'points', 'version', 'flagged', 'labels'];

export class HelmError extends Error {}
const fail = (msg) => { throw new HelmError(msg); };
const low = (s) => String(s ?? '').trim().toLowerCase();
const splitOwners = (s) => String(s || '').split(/[\/,]| and /).map((x) => x.trim()).filter((x) => x && x.toLowerCase() !== 'to confirm');
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

export function createHelm(store, opts = {}) {
  const appUrl = (opts.appUrl || '').replace(/\/+$/, '');
  const now = opts.now || (() => new Date());
  const iso = () => now().toISOString();
  const today = () => iso().slice(0, 10);

  async function load() {
    const [projects, sprints, team, issues, members] = await Promise.all([
      store.all('projects'), store.all('sprints'), store.get('meta', 'team'), store.all('issues'), store.members(),
    ]);
    const P = projects.map((p) => ({ _id: p.id, ...p.data }));
    if (!P.some((p) => p._id === 'lib')) P.unshift({ ...DEFPROJ });
    return {
      projects: P,
      sprints: sprints.map((s) => ({ _id: s.id, ...s.data })),
      team: (team?.members || []).filter((m) => m && m.name),
      issues: issues.map((i) => ({ id: i.id, ...i.data })),
      members,
    };
  }

  // ---------- people ----------
  async function me(ctx, w) {
    w = w || (await load());
    const m = w.members.find((x) => x.user_id === ctx.userId);
    if (!m || !m.active) fail('You need an active LCX Helm account. Ask an admin to invite you.');
    const t = w.team.find((x) => low(x.email) && low(x.email) === low(m.email)) || w.team.find((x) => low(x.name) === low(m.name));
    return { userId: m.user_id, email: m.email, name: t?.name || m.name, role: m.role };
  }
  const canWrite = (who) => who.role === 'admin' || who.role === 'member';
  const mustWrite = (who) => { if (!canWrite(who)) fail('You have view-only access in LCX Helm, so you can look but not change things.'); };

  function person(w, tok, who) {
    const t = low(tok).replace(/^@/, '');
    if (!t) return null;
    if (t === 'me' || t === 'myself') return who.name;
    const all = [...w.team.map((m) => ({ name: m.name, email: m.email, aliases: m.aliases || [] })),
      ...w.members.filter((m) => m.active && !w.team.some((x) => low(x.name) === low(m.name))).map((m) => ({ name: m.name, email: m.email, aliases: [] }))];
    const exact = all.find((m) => low(m.name) === t || low(m.email) === t || m.aliases.some((a) => low(a) === t));
    if (exact) return exact.name;
    const part = all.filter((m) => low(m.name).split(/\s+/).includes(t) || low(m.name).startsWith(t));
    if (part.length === 1) return part[0].name;
    if (part.length > 1) fail(`"${tok}" matches ${part.map((m) => m.name).join(', ')}. Use the full name.`);
    fail(`There's no one called "${tok}" in the LCX Helm team list.`);
  }
  const personByEmail = (w, email) => {
    const e = low(email);
    return w.team.find((m) => low(m.email) === e)?.name || w.members.find((m) => low(m.email) === e)?.name || null;
  };

  // ---------- spaces, sprints, statuses ----------
  function space(w, tok) {
    const t = low(tok);
    if (!t) return null;
    return w.projects.find((p) => low(p._id) === t || low(p.key) === t || low(p.name) === t)
      || fail(`There's no workspace "${tok}". Workspaces: ${w.projects.map((p) => `${p.name} (${p.key})`).join(', ')}.`);
  }
  const projOf = (w, it) => w.projects.find((p) => p._id === (it.project || 'lib')) || DEFPROJ;
  const statuses = (p) => (p.statuses?.length ? p.statuses : DEFST);
  const catOf = (w, it) => statuses(projOf(w, it)).find((s) => s.name === it.status)?.cat || (it.status === 'Done' ? 'done' : 'todo');
  function status(p, tok) {
    const t = low(tok);
    const st = statuses(p);
    return (st.find((s) => low(s.name) === t) || st.find((s) => low(s.name).startsWith(t))
      || (t === 'todo' || t === 'to do' || t === 'open' ? st.find((s) => s.cat === 'todo') : null)
      || (t === 'done' || t === 'closed' || t === 'complete' ? st.find((s) => s.cat === 'done') : null)
      || fail(`"${tok}" isn't a status in ${p.name}. Use one of: ${st.map((s) => s.name).join(', ')}.`)).name;
  }
  function sprint(w, p, tok) {
    const t = low(tok);
    if (!t || t === 'backlog' || t === 'none') return '';
    const sp = w.sprints.filter((s) => s.project === p._id);
    if (t === 'active' || t === 'current') return (sp.find((s) => s.state === 'active') || fail(`${p.name} has no sprint running.`))._id;
    return (sp.find((s) => low(s.name) === t || low(s._id) === t) || fail(`There's no sprint "${tok}" in ${p.name}.`))._id;
  }
  function kind(tok) {
    const t = low(tok);
    if (!t) return null;
    return Object.keys(KINDS).find((k) => k === t || low(KINDS[k]) === t || (t === 'gate' && k === 'gate'))
      || fail(`"${tok}" isn't an item type. Use one of: ${Object.values(KINDS).join(', ')}.`);
  }
  function priority(tok) {
    const t = low(tok);
    if (!t) return null;
    return PRI.find((p) => low(p) === t || low(p).startsWith(t)) || (t === 'medium' ? 'Normal' : fail(`Priority must be one of: ${PRI.join(', ')}.`));
  }

  // ---------- items ----------
  function find(w, ref) {
    const t = low(ref).replace(/^#/, '');
    const it = w.issues.find((i) => low(i.key) === t || low(i.id) === t);
    return it || fail(`There's no item ${ref}.`);
  }
  const url = (it) => (appUrl ? `${appUrl}/#i-${it.id}` : '');
  function show(w, it, full) {
    const p = projOf(w, it);
    const parent = it.parent && w.issues.find((x) => x.id === it.parent);
    const out = {
      key: it.key, title: it.title, type: KINDS[it.kind] || it.kind, status: it.status,
      assignee: (it.owners?.length ? it.owners : splitOwners(it.owner)).join(', ') || 'Unassigned',
      priority: it.priority || 'Normal', space: p.name, url: url(it),
    };
    if (it.due) out.due = it.due;
    if (it.points != null && it.points !== '') out.points = it.points;
    if (it.sprint) out.sprint = w.sprints.find((s) => s._id === it.sprint)?.name || it.sprint;
    if (parent) out.parent = `${parent.key} ${parent.title}`;
    if (it.labels?.length) out.labels = it.labels;
    if (it.version) out.release = it.version;
    if (it.flagged) out.flagged = true;
    if (full) {
      out.description = it.notes || '';
      out.created = it.created; out.updated = it.updated; out.reporter = it.reporter || '';
      out.subitems = w.issues.filter((x) => x.parent === it.id).map((x) => `${x.key} ${x.title} (${x.status})`);
    }
    return out;
  }

  function nextKey(w, p) {
    const re = new RegExp('^' + p.key + '-(\\d+)$', 'i');
    const n = Math.max(0, ...w.issues.map((i) => +((i.key || '').match(re)?.[1] || 0))) + 1;
    return { key: `${p.key}-${n}`, id: `${p._id}-${n}`.toLowerCase() };
  }

  // apply changes the way the app does: history, completed date, owners list
  function applyChanges(w, it, ch, who) {
    const wasDone = catOf(w, it) === 'done', nowDone = catOf(w, { ...it, ...ch }) === 'done';
    if (nowDone && !wasDone && !it.completedOn) ch.completedOn = today();
    if (!nowDone && wasDone) ch.completedOn = null;
    if ('owner' in ch) ch.owners = splitOwners(ch.owner);
    const label = (k, v) => k === 'sprint' ? (w.sprints.find((s) => s._id === v)?.name || 'Backlog')
      : k === 'parent' ? (w.issues.find((x) => x.id === v)?.key || 'None')
      : k === 'flagged' ? (v ? 'Flagged' : 'Not flagged') : Array.isArray(v) ? v.join(', ') : v ?? '';
    const hist = [...(it.history || [])];
    for (const k of TRACK) if (k in ch && JSON.stringify(it[k] ?? '') !== JSON.stringify(ch[k] ?? '')) {
      hist.push({ t: iso(), by: who.userId, f: k, from: String(label(k, it[k])), to: String(label(k, ch[k])) });
    }
    return { ...it, ...ch, history: hist.slice(-60), updated: iso() };
  }
  const strip = (it) => { const c = { ...it }; delete c.id; delete c._id; return c; };

  // turn friendly fields into item fields, checking each one
  function fields(w, p, input, who, forCreate) {
    const ch = {};
    if (input.title != null) { const t = String(input.title).trim(); if (!t) fail('The title can\'t be empty.'); ch.title = t.slice(0, 300); }
    if (input.description != null) ch.notes = String(input.description);
    if (input.type) ch.kind = kind(input.type);
    if (input.status) ch.status = status(p, input.status);
    if (input.priority) ch.priority = priority(input.priority);
    if (input.assignee != null) {
      const list = (Array.isArray(input.assignee) ? input.assignee : String(input.assignee).split(/,| and /)).map((x) => String(x).trim()).filter(Boolean);
      ch.owner = list.some((x) => /^(none|nobody|unassigned)$/i.test(x)) ? '' : list.map((x) => person(w, x, who)).join(', ');
    }
    if (input.due != null) { if (input.due && !isDate(input.due)) fail('Give the due date as YYYY-MM-DD.'); ch.due = input.due || null; }
    if (input.points != null) { const n = input.points === '' ? null : Number(input.points); if (n != null && !(n >= 0)) fail('Points must be a number.'); ch.points = n; }
    if (input.labels != null) ch.labels = (Array.isArray(input.labels) ? input.labels : String(input.labels).split(',')).map((x) => String(x).trim()).filter(Boolean);
    if (input.sprint != null) ch.sprint = sprint(w, p, input.sprint);
    if (input.parent != null) {
      if (!input.parent || /^none$/i.test(input.parent)) ch.parent = '';
      else { const par = find(w, input.parent); if (forCreate !== true && par.id === forCreate) fail('An item can\'t be its own parent.'); ch.parent = par.id; }
    }
    if (input.release != null) {
      const v = String(input.release).trim();
      if (v && !(p.versions || []).some((x) => low(x.name) === low(v))) fail(`There's no release "${v}" in ${p.name}.`);
      ch.version = v ? (p.versions || []).find((x) => low(x.name) === low(v)).name : '';
    }
    if (input.flagged != null) ch.flagged = !!input.flagged;
    return ch;
  }

  return {
    load,
    me: (ctx) => me(ctx),
    personByEmail: async (email) => personByEmail(await load(), email),

    async whoami(ctx) {
      const w = await load(); const who = await me(ctx, w);
      return { name: who.name, email: who.email, role: who.role, can_edit: canWrite(who) };
    },

    async listSpaces(ctx) {
      const w = await load(); await me(ctx, w);
      return w.projects.map((p) => ({
        key: p.key, name: p.name, statuses: statuses(p).map((s) => s.name),
        active_sprint: w.sprints.find((s) => s.project === p._id && s.state === 'active')?.name || null,
        releases: (p.versions || []).filter((v) => !v.released).map((v) => v.name),
        open_items: w.issues.filter((i) => (i.project || 'lib') === p._id && catOf(w, i) !== 'done').length,
      }));
    },

    async listPeople(ctx) {
      const w = await load(); await me(ctx, w);
      const seen = new Set(); const out = [];
      for (const t of w.team) { seen.add(low(t.name)); out.push({ name: t.name, role: t.role || '', email: t.email || '' }); }
      for (const m of w.members) if (m.active && !seen.has(low(m.name))) out.push({ name: m.name, role: '', email: m.email });
      return out;
    },

    async listSprints(ctx, { space: sp } = {}) {
      const w = await load(); await me(ctx, w);
      const p = sp ? space(w, sp) : null;
      return w.sprints.filter((s) => !p || s.project === p._id).map((s) => ({
        name: s.name, space: (w.projects.find((x) => x._id === s.project) || {}).key, state: s.state || 'future',
        start: s.start || null, end: s.end || null, goal: s.goal || '',
        items: w.issues.filter((i) => i.sprint === s._id).length,
        done: w.issues.filter((i) => i.sprint === s._id && catOf(w, i) === 'done').length,
      }));
    },

    async findItems(ctx, q = {}) {
      const w = await load(); const who = await me(ctx, w);
      const p = q.space ? space(w, q.space) : null;
      const owner = q.assignee ? (/^(none|nobody|unassigned)$/i.test(q.assignee) ? '' : person(w, q.assignee, who)) : null;
      const k = q.type ? kind(q.type) : null;
      const pr = q.priority ? priority(q.priority) : null;
      const words = low(q.text).split(/\s+/).filter(Boolean);
      let list = w.issues.filter((it) => {
        if (p && (it.project || 'lib') !== p._id) return false;
        if (owner != null) { const o = (it.owners?.length ? it.owners : splitOwners(it.owner)).map(low); if (owner === '' ? o.length : !o.includes(low(owner))) return false; }
        if (k && it.kind !== k) return false;
        if (pr && it.priority !== pr) return false;
        if (q.status && low(it.status) !== low(q.status) && !(low(q.status) === 'open' && catOf(w, it) !== 'done') && !(low(q.status) === 'done' && catOf(w, it) === 'done')) return false;
        if (q.open_only !== false && !q.status && catOf(w, it) === 'done') return false;
        if (q.sprint) { const pp = projOf(w, it); let sid; try { sid = sprint(w, pp, q.sprint); } catch { return false; } if (it.sprint !== sid) return false; }
        if (q.overdue && !(it.due && it.due < today() && catOf(w, it) !== 'done')) return false;
        if (q.label && !(it.labels || []).some((l) => low(l) === low(q.label))) return false;
        if (words.length) { const hay = low(`${it.key} ${it.title} ${it.notes || ''} ${(it.labels || []).join(' ')}`); if (!words.every((x) => hay.includes(x))) return false; }
        return true;
      });
      const rank = { Critical: 0, High: 1, Normal: 2, Low: 3 };
      list.sort((a, b) => (rank[a.priority] ?? 2) - (rank[b.priority] ?? 2) || String(b.updated || '').localeCompare(String(a.updated || '')));
      const total = list.length;
      list = list.slice(0, Math.min(Math.max(+q.limit || 20, 1), 50));
      return { total, shown: list.length, items: list.map((it) => show(w, it)) };
    },

    async getItem(ctx, { key }) {
      const w = await load(); await me(ctx, w);
      const it = find(w, key);
      const out = show(w, it, true);
      const comments = (await store.all('comments')).map((c) => c.data).filter((c) => c.issue === it.id)
        .sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(-10);
      const nameOf = (id) => w.members.find((m) => m.user_id === id)?.name || 'Someone';
      out.comments = comments.map((c) => ({ by: nameOf(c.by), at: c.at, text: c.text }));
      return out;
    },

    async createItem(ctx, input = {}) {
      const w = await load(); const who = await me(ctx, w); mustWrite(who);
      if (!String(input.title || '').trim()) fail('Give the new item a title.');
      const p = input.space ? space(w, input.space) : (input.parent ? projOf(w, find(w, input.parent)) : w.projects.find((x) => x._id === 'lib'));
      const ch = fields(w, p, input, who, true);
      for (let attempt = 0; attempt < 5; attempt++) {
        const { key, id } = nextKey(w, p);
        const it = {
          key, project: p._id, kind: 'task', title: '', owner: '', owners: [], priority: 'Normal',
          status: statuses(p).find((s) => s.cat === 'todo')?.name || statuses(p)[0].name,
          due: null, start: null, completedOn: null, notes: '', labels: [], components: [], version: '', sprint: '', parent: '',
          points: null, worklog: [], links: [], flagged: false, watchers: [who.name], attachments: [],
          created: iso(), updated: iso(), history: [], createdBy: who.userId, reporter: who.name, ...ch,
        };
        it.owners = splitOwners(it.owner);
        try {
          await store.save(who.userId, ctx.via, 'issues', id, it, true);
          return show(w, { id, ...it });
        } catch (e) {
          if (!/duplicate|unique|23505|already exists/i.test(String(e?.message || e?.code || e))) throw e;
          w.issues.push({ id, key });   // someone took that key a moment ago: try the next one
        }
      }
      fail('Couldn\'t pick a free item key. Try again.');
    },

    async updateItem(ctx, input = {}) {
      const w = await load(); const who = await me(ctx, w); mustWrite(who);
      const it = find(w, input.key);
      const ch = fields(w, projOf(w, it), input, who, it.id);
      if (!Object.keys(ch).length) fail('Say what to change: title, description, status, assignee, priority, due, points, labels, sprint, parent, release or flagged.');
      const next = applyChanges(w, it, ch, who);
      await store.save(who.userId, ctx.via, 'issues', it.id, strip(next), false);
      return show(w, next);
    },

    async addComment(ctx, { key, text }) {
      const w = await load(); const who = await me(ctx, w); mustWrite(who);
      const it = find(w, key);
      const body = String(text || '').trim();
      if (!body) fail('The comment is empty.');
      const mentions = w.team.filter((m) => body.includes('@' + m.name)).map((m) => m.name);
      const id = 'c' + now().getTime().toString(36) + Math.random().toString(36).slice(2, 7);
      await store.save(who.userId, ctx.via, 'comments', id, { issue: it.id, text: body.slice(0, 5000), by: who.userId, at: iso(), mentions }, true);
      return { key: it.key, comment: body, mentions, url: url(it) };
    },

    // for Slack link previews and notifications
    async itemSummary(ref) { const w = await load(); const it = find(w, ref); return { ...show(w, it), id: it.id }; },
    async spaceOf(ref) { const w = await load(); return space(w, ref); },
    url,
  };
}

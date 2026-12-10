// Connects the tracker to Supabase. It gives the app the same small interface it used on
// claude.ai (db.collection().onSnapshot, db.doc().set/delete, user, assets), so the app code
// itself stays the same.

const PAGE = 1000;

export function makePlatform(sb, session, me, members) {
  const uid = session.user.id;
  let team = members; // [{user_id,email,name,role,active}]
  const colls = new Map(); // coll -> {rows: Map(id -> data), cbs: [], loaded, timer}
  const docCbs = new Map(); // "coll/id" -> [cb]

  const snapOf = (c) => ({
    docs: [...c.rows].map(([id, data]) => ({ id, data: () => data })),
  });
  const fire = (name) => {
    const c = colls.get(name);
    if (c && c.loaded && c.cbs.length) {
      clearTimeout(c.timer);
      c.timer = setTimeout(() => { const s = snapOf(c); c.cbs.forEach((cb) => cb(s)); }, 25);
    }
    for (const [path, cbs] of docCbs) {
      if (!path.startsWith(name + '/')) continue;
      const id = path.slice(name.length + 1), d = c?.rows.get(id);
      cbs.forEach((cb) => cb({ exists: !!d, data: () => d || {} }));
    }
  };
  const coll = (name) => {
    if (!colls.has(name)) colls.set(name, { rows: new Map(), cbs: [], loaded: false, loading: null, seen: new Set() });
    return colls.get(name);
  };
  async function load(name) {
    const c = coll(name);
    if (c.loading) return c.loading;
    c.loading = (async () => {
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await sb.from('docs').select('id,data').eq('coll', name).order('id').range(from, from + PAGE - 1);
        if (error) throw error;
        // live changes that arrived while loading win over the loaded copy
        for (const r of data) if (!c.seen.has(r.id)) c.rows.set(r.id, r.data);
        if (data.length < PAGE) break;
      }
      c.loaded = true;
      fire(name);
    })();
    return c.loading;
  }

  // one live channel for every collection
  let online = true;
  const channel = sb.channel('lcx-docs')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, (p) => {
      const row = p.eventType === 'DELETE' ? p.old : p.new;
      if (!row || !row.coll) return;
      const c = coll(row.coll);
      c.seen.add(row.id);
      if (p.eventType === 'DELETE') c.rows.delete(row.id); else c.rows.set(row.id, row.data);
      fire(row.coll);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, async (p) => {
      const row = p.new && p.new.user_id ? p.new : p.old;
      if (row && row.user_id === uid && p.eventType !== 'INSERT') {
        if (p.eventType === 'DELETE' || !p.new.active || p.new.role !== me.role) { location.reload(); return; }
      }
      await reloadMembers();
    })
    .subscribe((status) => {
      const dot = document.getElementById('dot');
      if (status === 'SUBSCRIBED') {
        if (!online) { // came back: catch up on anything missed while offline
          for (const [name, c] of colls) { c.loading = null; c.seen.clear(); c.rows.clear(); load(name).catch(() => {}); }
        }
        online = true;
        if (dot) dot.style.background = 'var(--green)';
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        online = false;
        if (dot) dot.style.background = 'var(--red)';
      }
    });

  const split = (path) => { const i = path.indexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; };

  const db = {
    collection(name) {
      return {
        onSnapshot(cb, onErr) {
          const c = coll(name);
          c.cbs.push(cb);
          if (c.loaded) cb(snapOf(c)); else load(name).catch((e) => onErr && onErr(e));
          return () => { c.cbs = c.cbs.filter((x) => x !== cb); };
        },
      };
    },
    doc(path) {
      const [name, id] = split(path);
      return {
        onSnapshot(cb, onErr) {
          if (!docCbs.has(path)) docCbs.set(path, []);
          docCbs.get(path).push(cb);
          const c = coll(name);
          if (c.loaded) { const d = c.rows.get(id); cb({ exists: !!d, data: () => d || {} }); }
          else load(name).catch((e) => onErr && onErr(e));
          return () => docCbs.set(path, docCbs.get(path).filter((x) => x !== cb));
        },
        async set(data) {
          const clean = JSON.parse(JSON.stringify(data ?? {}));
          const { error } = await sb.from('docs').upsert({ coll: name, id, data: clean });
          if (error) throw new Error(friendly(error));
          const c = coll(name); c.seen.add(id); c.rows.set(id, clean);
        },
        async delete() {
          const { error } = await sb.from('docs').delete().eq('coll', name).eq('id', id);
          if (error) throw new Error(friendly(error));
          const c = coll(name); c.seen.add(id); c.rows.delete(id);
        },
      };
    },
  };

  const user = {
    async id() { return uid; },
    async canEdit() { return me.role === 'admin'; },
    async can(what) { return what === 'data.write' ? me.role !== 'viewer' : true; },
    async profiles(ids) {
      const out = {};
      for (const i of ids) { const m = team.find((x) => x.user_id === i); if (m) out[i] = { name: m.name }; }
      return out;
    },
  };

  // attachments: private bucket, shown through short-lived signed links
  const urls = new Map(); // path -> {url, until}
  const pending = new Set();
  let batchTimer = null;
  function blobUrl(id) {
    const hit = urls.get(id);
    if (hit && hit.until > Date.now()) return hit.url;
    pending.add(id);
    clearTimeout(batchTimer);
    batchTimer = setTimeout(async () => {
      const ids = [...pending]; pending.clear();
      const { data } = await sb.storage.from('attachments').createSignedUrls(ids, 3600);
      for (const r of data || []) if (r.signedUrl) urls.set(r.path, { url: r.signedUrl, until: Date.now() + 3300e3 });
      if (window.LCX_onBlob) window.LCX_onBlob();
    }, 20);
    return 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  }
  const assets = {
    async upload(file) {
      const safe = (file.name || 'file').replace(/[^\w.\-]+/g, '_').slice(-80);
      const path = `${uid}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
      const { error } = await sb.storage.from('attachments').upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
      if (error) throw new Error(friendly(error));
      return { id: path, contentType: file.type, sizeBytes: file.size };
    },
  };

  async function reloadMembers() {
    const { data } = await sb.from('members').select('user_id,email,name,role,active').order('name');
    if (data) team = data;
    if (window.render && location.hash === '#people') window.render();
  }

  async function invoke(action, body) {
    const { data, error } = await sb.functions.invoke('admin-users', { body: { action, ...body } });
    if (error) {
      let msg = error.message;
      try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch { /* keep message */ }
      throw new Error(msg);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function importExport(exp, say) {
    if (exp?.format !== 'lcx-helm-export' && exp?.format !== 'lcx-tracker-export') throw new Error('That file is not an LCX Helm export');
    const moved = {};
    const files = Object.entries(exp.files || {});
    let n = 0;
    for (const [oldId, f] of files) {
      say(`Uploading attached files ${++n} of ${files.length}…`);
      const bin = Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0));
      const path = 'imported/' + oldId.replace(/[^\w.\-]+/g, '_');
      const { error } = await sb.storage.from('attachments').upload(path, new Blob([bin], { type: f.type || 'application/octet-stream' }), { upsert: true, contentType: f.type || 'application/octet-stream' });
      if (!error) moved[oldId] = path;
    }
    // "merge" entries add to a record that is already here instead of replacing it:
    // fill = only set fields that are empty now; unionBy = add to a list, matching on that field
    let merged = 0, skipped = 0;
    const docs = [];
    for (const d of exp.docs) {
      if (d.coll === 'issues' && Array.isArray(d.data.attachments)) d.data.attachments = d.data.attachments.map((a) => (moved[a.id] ? { ...a, id: moved[a.id] } : a));
      if (d.mode !== 'merge') { docs.push({ coll: d.coll, id: String(d.id), data: d.data }); continue; }
      const { data: cur } = await sb.from('docs').select('data').eq('coll', d.coll).eq('id', String(d.id)).maybeSingle();
      if (!cur) { if (d.ifMissing === 'skip') { skipped++; continue; } docs.push({ coll: d.coll, id: String(d.id), data: d.data }); continue; }
      docs.push({ coll: d.coll, id: String(d.id), data: mergeData(cur.data || {}, d.data, d) });
      merged++;
    }
    for (const [id, name] of Object.entries(exp.names || {})) if (!docs.some((d) => d.coll === 'userlinks' && d.id === id)) docs.push({ coll: 'userlinks', id, data: { name } });
    for (let i = 0; i < docs.length; i += 200) {
      say(`Saving records ${Math.min(i + 200, docs.length)} of ${docs.length}…`);
      const { error } = await sb.from('docs').upsert(docs.slice(i, i + 200));
      if (error) throw new Error(friendly(error));
    }
    // show the imported data straight away
    for (const name of new Set(docs.map((d) => d.coll))) {
      const c = coll(name); c.loading = null; c.seen.clear(); c.rows.clear();
      if (c.cbs.length || [...docCbs.keys()].some((k) => k.startsWith(name + '/'))) await load(name).catch(() => {});
    }
    return { records: docs.length, merged, skipped, files: Object.keys(moved).length, missed: files.length - Object.keys(moved).length };
  }

  window.LCX = {
    importExport,
    me: () => me,
    members: () => team,
    reloadMembers,
    blobUrl,
    invoke,
    async setRole(userId, role) {
      const { error } = await sb.from('members').update({ role }).eq('user_id', userId);
      if (error) throw new Error(friendly(error));
      await reloadMembers();
    },
    async changePassword(pw) {
      const { error } = await sb.auth.updateUser({ password: pw });
      if (error) throw error;
    },
    async signOut() {
      await sb.removeChannel(channel).catch(() => {});
      await sb.auth.signOut();
      location.replace(location.pathname);
    },
  };

  window.claude = {
    async use(name) {
      if (name === 'db') return db;
      if (name === 'user') return user;
      if (name === 'assets') return assets;
      throw new Error('Not available: ' + name);
    },
  };
}

export function mergeData(cur, add, opt = {}) {
  const out = { ...cur };
  const empty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
  for (const [k, v] of Object.entries(add)) {
    const by = opt.unionBy && opt.unionBy[k];
    if (by && Array.isArray(cur[k]) && Array.isArray(v)) out[k] = [...cur[k].filter((x) => !v.some((y) => y[by] === x[by])), ...v];
    else if (opt.fill && !empty(cur[k])) continue;
    else out[k] = v;
  }
  return out;
}

function friendly(e) {
  const m = e?.message || String(e);
  if (/row-level security|permission denied/i.test(m)) return 'You do not have permission to make this change';
  if (/JWT|expired/i.test(m)) return 'Your session expired. Reload the page to sign in again';
  return m;
}

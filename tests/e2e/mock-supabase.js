// Fake Supabase client for the browser tests. It copies the access rules in
// supabase/migrations/0001_init.sql so the app can be tested without a real project.
// Test accounts (made up): admin, member and viewer @example.com. Two-factor code: 123456.
(() => {
  const SEED = window.__SEED || [];
  const USERS = {
    'admin@example.com': { id: 'u-admin', pw: 'admin-pass-1234', role: 'admin', name: 'Asha Admin', mfa: true },
    'member@example.com': { id: 'u-member', pw: 'member-pass-1234', role: 'member', name: 'Mona Member', mfa: false },
    'viewer@example.com': { id: 'u-viewer', pw: 'viewer-pass-1234', role: 'viewer', name: 'Vik Viewer', mfa: true },
    'stranger@example.org': { id: 'u-none', pw: 'stranger-pass-1', role: null, name: 'X', mfa: false },
  };
  const ls = (k, v) => v === undefined ? JSON.parse(localStorage.getItem('mock.' + k) || 'null') : localStorage.setItem('mock.' + k, JSON.stringify(v));
  const docs = new Map(SEED.map((s) => [s.path, s.data]));
  const members = new Map(Object.entries(USERS).filter(([, u]) => u.role).map(([e, u]) => [u.id, { user_id: u.id, email: e, name: u.name, role: u.role, active: true }]));
  let session = ls('session'); // {email, aal}
  const factors = ls('factors') || { 'u-admin': [{ id: 'f1', status: 'verified', factor_type: 'totp' }], 'u-viewer': [{ id: 'f3', status: 'verified', factor_type: 'totp' }] };
  const listeners = [], handlers = [];
  const save = () => { ls('session', session); ls('factors', factors); };
  const me = () => session && USERS[session.email];
  const role = () => { const u = me(); const m = u && members.get(u.id); return m && m.active ? m.role : null; };
  const aal2 = () => session && session.aal === 'aal2';
  const canWrite = (c) => aal2() && (role() === 'admin' || (role() === 'member' && !['meta', 'projects'].includes(c)));
  const canDel = (c, d) => canWrite(c) && (role() === 'admin' || !['issues', 'sprints', 'comments'].includes(c) || (c === 'comments' && d?.by === me().id));
  const sess = () => session && { user: { id: me().id, email: session.email }, access_token: 't' };
  window.__calls = [];
  const emit = (eventType, table, n, o) => handlers.forEach((h) => h.t === table && h.cb({ eventType, new: n || {}, old: o || {} }));
  window.__emitDoc = (path, data) => { const [c, id] = [path.slice(0, path.indexOf('/')), path.slice(path.indexOf('/') + 1)]; if (data == null) { docs.delete(path); emit('DELETE', 'docs', null, { coll: c, id }); } else { docs.set(path, data); emit('UPDATE', 'docs', { coll: c, id, data }); } };
  window.__docs = docs; window.__members = members;

  function q(table) {
    const st = { table, f: [], op: 'select', range: null, single: false, body: null };
    const run = async () => {
      window.__calls.push({ table, op: st.op });
      if (table === 'members') {
        if (st.op === 'update') {
          if (!(aal2() && role() === 'admin')) return { data: null, error: null };
          const id = st.f.find((x) => x[0] === 'user_id')[1]; const m = members.get(id);
          if (m.role === 'admin' && st.body.role && st.body.role !== 'admin' && [...members.values()].filter((x) => x.role === 'admin' && x.active).length < 2) return { error: { message: 'There must be at least one active admin' } };
          Object.assign(m, st.body); emit('UPDATE', 'members', { ...m }); return { data: null, error: null };
        }
        let rows = [...members.values()].filter((m) => (aal2() && role()) || m.user_id === me()?.id);
        for (const [k, v] of st.f) rows = rows.filter((r) => r[k] === v);
        rows = rows.map((r) => ({ ...r }));
        return { data: st.single ? rows[0] || null : rows, error: null };
      }
      // docs
      const coll = st.f.find((x) => x[0] === 'coll')?.[1], id = st.f.find((x) => x[0] === 'id')?.[1];
      if (st.op === 'select') {
        if (!(aal2() && role())) return { data: [], error: null };
        let rows = [...docs].filter(([p]) => p.startsWith(coll + '/')).map(([p, d]) => ({ id: p.slice(coll.length + 1), data: JSON.parse(JSON.stringify(d)) }));
        rows.sort((a, b) => a.id < b.id ? -1 : 1);
        if (id) rows = rows.filter((r) => r.id === id);
        if (st.range) rows = rows.slice(st.range[0], st.range[1] + 1);
        return { data: st.single ? rows[0] || null : rows, error: null };
      }
      if (st.op === 'upsert') {
        for (const b of [].concat(st.body)) { if (!canWrite(b.coll)) return { error: { message: 'new row violates row-level security policy' } }; docs.set(b.coll + '/' + b.id, b.data); } return { data: null, error: null };
      }
      if (st.op === 'delete') {
        if (!canDel(coll, docs.get(coll + '/' + id))) return { data: null, error: null }; // silently nothing, like RLS
        docs.delete(coll + '/' + id); return { data: null, error: null };
      }
    };
    const api = {
      select() { return api; }, eq(k, v) { st.f.push([k, v]); return api; }, order() { return api; },
      range(a, b) { st.range = [a, b]; return api; }, maybeSingle() { st.single = true; return api; },
      upsert(b) { st.op = 'upsert'; st.body = b; return api; }, delete() { st.op = 'delete'; return api; }, update(b) { st.op = 'update'; st.body = b; return api; },
      then(ok, bad) { return run().then(ok, bad); },
    };
    return api;
  }

  window.__LCX_SB = {
    from: q,
    channel() { const ch = { on(_, o, cb) { handlers.push({ t: o.table, cb }); return ch; }, subscribe(cb) { setTimeout(() => cb('SUBSCRIBED'), 5); return ch; } }; return ch; },
    removeChannel: async () => {},
    storage: { from: () => ({
      async upload(path, file) { if (!canWrite('x')) return { error: { message: 'denied' } }; window.__uploads = (window.__uploads || 0) + 1; return { data: { path }, error: null }; },
      async createSignedUrls(paths) { return { data: paths.map((p) => ({ path: p, signedUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' })) }; },
    }) },
    functions: { async invoke(name, { body }) {
      window.__calls.push({ fn: name, body });
      if (role() !== 'admin') return { data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { json: async () => ({ error: 'Only admins can manage accounts' }) } } };
      if (body.action === 'invite') { if ([...members.values()].some((m) => m.email === body.email)) return { data: { error: 'That person already has an account' } }; const id = 'u-' + Math.random().toString(36).slice(2, 7); members.set(id, { user_id: id, email: body.email, name: body.name, role: body.role, active: true }); }
      if (body.action === 'set_active') members.get(body.user_id).active = body.active === 'true' || body.active === true;
      if (body.action === 'remove') members.delete(body.user_id);
      return { data: { ok: true }, error: null };
    } },
    auth: {
      async getSession() { return { data: { session: sess() } }; },
      onAuthStateChange(cb) { listeners.push(cb); return { data: { subscription: { unsubscribe() {} } } }; },
      async signInWithPassword({ email, password }) { const u = USERS[email]; if (!u || u.pw !== password) return { error: { message: 'Invalid login credentials' } }; session = { email, aal: 'aal1' }; save(); return { data: {}, error: null }; },
      async signInWithOAuth(o) { window.__oauth = o; return { error: null }; },
      async resetPasswordForEmail(e, o) { window.__reset = { e, o }; return { error: null }; },
      async updateUser(b) { window.__pwSet = b.password; return { error: null }; },
      async signOut() { session = null; save(); listeners.forEach((l) => l('SIGNED_OUT')); return {}; },
      oauth: {
        async getAuthorizationDetails(id) { if (id === 'gone') return { error: { message: 'Authorization not found' } }; return { data: { authorization_id: id, client: { name: 'Claude' }, scope: 'openid email', redirect_uri: 'https://claude.ai/api/mcp/auth_callback', user: { id: me().id, email: session.email } }, error: null }; },
        async approveAuthorization(id, o) { localStorage.setItem('mock.consent', JSON.stringify({ id, ok: true, o })); return { data: { redirect_url: '/#approved' }, error: null }; },
        async denyAuthorization(id, o) { localStorage.setItem('mock.consent', JSON.stringify({ id, ok: false, o })); return { data: { redirect_url: '/#denied' }, error: null }; },
      },
      mfa: {
        async listFactors() { const f = factors[me().id] || []; return { data: { all: f, totp: f } }; },
        async unenroll({ factorId }) { factors[me().id] = (factors[me().id] || []).filter((f) => f.id !== factorId); save(); return {}; },
        async enroll() { const f = { id: 'f-new', status: 'unverified', factor_type: 'totp' }; factors[me().id] = [...(factors[me().id] || []), f]; save(); return { data: { id: 'f-new', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>', secret: 'JBSWY3DPEHPK3PXP' } } }; },
        async challengeAndVerify({ factorId, code }) { if (code !== '123456') return { error: { message: 'Invalid TOTP code' } }; const f = (factors[me().id] || []).find((x) => x.id === factorId); if (f) f.status = 'verified'; session.aal = 'aal2'; save(); return { data: {}, error: null }; },
        async getAuthenticatorAssuranceLevel() { return { data: { currentLevel: session.aal, nextLevel: (factors[me().id] || []).some((f) => f.status === 'verified') ? 'aal2' : 'aal1' } }; },
      },
    },
  };
})();

// A tiny stand-in for Supabase (REST, RPC and Auth) so the real edge functions can run in tests.
import http from 'node:http';

export function fakeSupabase({ users = {}, members = [], docs = [], onSave } = {}) {
  const tables = { docs: docs.map((d) => ({ ...d })), members, helm_settings: [{ key: 'notify_secret', value: 's3cret' }], slack_users: [] };
  const calls = [];
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    let body = '';
    for await (const c of req) body += c;
    calls.push({ method: req.method, path: u.pathname, query: u.search, body });
    const send = (code, data) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(data === undefined ? '' : JSON.stringify(data)); };
    if (u.pathname === '/auth/v1/user') {
      const tok = (req.headers.authorization || '').replace('Bearer ', '');
      return users[tok] ? send(200, users[tok]) : send(401, { msg: 'invalid JWT', code: 401 });
    }
    if (u.pathname === '/rest/v1/rpc/helm_save') {
      const a = JSON.parse(body);
      const m = members.find((x) => x.user_id === a.p_actor && x.active);
      if (!m || m.role === 'viewer') return send(403, { code: '42501', message: 'Your role in LCX Helm can\'t make this change' });
      const i = tables.docs.findIndex((d) => d.coll === a.p_coll && d.id === a.p_id);
      if (i >= 0 && a.p_insert) return send(409, { code: '23505', message: 'duplicate key value violates unique constraint' });
      const row = { coll: a.p_coll, id: a.p_id, data: a.p_data };
      if (i >= 0) tables.docs[i] = row; else tables.docs.push(row);
      onSave?.(a);
      return send(200, null);
    }
    const t = u.pathname.match(/^\/rest\/v1\/(\w+)$/)?.[1];
    if (!t || !tables[t]) return send(404, { message: 'no table ' + u.pathname });
    if (req.method === 'POST') {   // upsert
      for (const r of [].concat(JSON.parse(body))) {
        const k = Object.keys(r)[0];
        const i = tables[t].findIndex((x) => x[k] === r[k]);
        if (i >= 0) tables[t][i] = { ...tables[t][i], ...r }; else tables[t].push(r);
      }
      return send(201, []);
    }
    let rows = tables[t];
    for (const [k, v] of u.searchParams) {
      if (['select', 'limit', 'offset', 'order'].includes(k)) continue;
      const [op, ...rest] = v.split('.'); const val = rest.join('.');
      rows = rows.filter((r) => op === 'eq' ? String(r[k]) === val : op === 'ilike' ? String(r[k]).toLowerCase() === val.toLowerCase() : true);
    }
    const range = req.headers.range?.match(/(\d+)-(\d+)/);
    const off = +(u.searchParams.get('offset') || range?.[1] || 0), lim = +(u.searchParams.get('limit') || (range ? range[2] - range[1] + 1 : 1e9));
    rows = rows.slice(off, off + lim);
    const cols = (u.searchParams.get('select') || '*').split(',');
    const pick = (r) => cols[0] === '*' ? r : Object.fromEntries(cols.map((c) => [c, r[c]]));
    if ((req.headers.accept || '').includes('vnd.pgrst.object')) return rows.length ? send(200, pick(rows[0])) : send(406, { code: 'PGRST116', message: 'no rows' });
    return send(200, rows.map(pick));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}`, tables, calls, close: () => server.close() })));
}

// Reads and writes LCX Helm data with the server (service role) client.
// Every write goes through helm_save, which checks the person's role and fills the audit log.

export function supabaseStore(admin) {
  return {
    async all(coll) {
      const rows = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await admin.from('docs').select('id,data').eq('coll', coll).range(from, from + 999);
        if (error) throw new Error(error.message);
        rows.push(...data);
        if (data.length < 1000) return rows;
      }
    },
    async get(coll, id) {
      const { data, error } = await admin.from('docs').select('data').eq('coll', coll).eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      return data?.data ?? null;
    },
    async members() {
      const { data, error } = await admin.from('members').select('user_id,email,name,role,active');
      if (error) throw new Error(error.message);
      return data;
    },
    async save(userId, via, coll, id, data, insertOnly) {
      const { error } = await admin.rpc('helm_save', {
        p_actor: userId, p_via: via || null, p_coll: coll, p_id: id, p_data: data, p_insert: !!insertOnly,
      });
      if (error) {
        const e = new Error(error.code === '23505' ? 'duplicate key: ' + error.message : error.message);
        e.code = error.code;
        throw e;
      }
    },
  };
}

// In-memory store for tests and local tries
export function memoryStore(seed = {}) {
  const docs = new Map();
  for (const [coll, rows] of Object.entries(seed.docs || {})) for (const [id, data] of Object.entries(rows)) docs.set(coll + '/' + id, structuredClone(data));
  const members = seed.members || [];
  const log = [];
  return {
    docs, log,
    async all(coll) { return [...docs].filter(([k]) => k.startsWith(coll + '/')).map(([k, data]) => ({ id: k.slice(coll.length + 1), data: structuredClone(data) })); },
    async get(coll, id) { const d = docs.get(coll + '/' + id); return d ? structuredClone(d) : null; },
    async members() { return members; },
    async save(userId, via, coll, id, data, insertOnly) {
      const m = members.find((x) => x.user_id === userId && x.active);
      if (!m) throw new Error('No active LCX Helm account');
      if (!(m.role === 'admin' || (m.role === 'member' && !['meta', 'projects'].includes(coll)))) throw new Error('Your role in LCX Helm can\'t make this change');
      if (insertOnly && docs.has(coll + '/' + id)) { const e = new Error('duplicate key'); e.code = '23505'; throw e; }
      docs.set(coll + '/' + id, structuredClone(data));
      log.push({ userId, via, coll, id });
    },
  };
}

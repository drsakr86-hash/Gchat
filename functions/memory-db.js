// Tiny in-memory stand-in for the parts of admin Firestore that registry.js uses (tests only).
// Transactions are optimistic: a document or query that changed since it was read causes a rerun.
export function memoryDb() {
  const docs = new Map(), versions = new Map();
  let writes = 0;
  const copy = v => (v === undefined ? undefined : structuredClone(v));
  const snap = path => ({ id: path.split('/').pop(), exists: docs.has(path), data: () => copy(docs.get(path)) });
  const put = (path, data) => { if (data === undefined) docs.delete(path); else docs.set(path, copy(data)); versions.set(path, (versions.get(path) || 0) + 1); writes++; };
  const children = col => [...docs.keys()].filter(k => k.startsWith(col + '/') && k.split('/').length === col.split('/').length + 1);
  const query = (col, filter) => ({
    path: col, filter,
    where: (field, op, value) => query(col, { field, value }),
    async get() { await null; return run(this); }
  });
  const run = q => ({ docs: children(q.path).filter(k => !q.filter || (docs.get(k)[q.filter.field] || []).includes(q.filter.value)).map(snap) });
  const ref = path => ({ path, id: path.split('/').pop(), get: async () => snap(path), set: async d => put(path, d), update: async d => put(path, { ...docs.get(path), ...d }) });
  const db = {
    doc: ref, collection: col => query(col),
    getAll: async (...refs) => refs.map(r => snap(r.path)),
    async runTransaction(fn) {
      for (let attempt = 0; attempt < 25; attempt++) {
        const seen = new Map(), queries = [], ops = [];
        const tx = {
          async get(t) {
            await new Promise(r => setImmediate(r));   // lets concurrent transactions interleave
            if (ops.length) throw new Error('read after write');
            if (t.where) { const res = run(t); queries.push([t, res.docs.map(d => d.id).join()]); return res; }
            seen.set(t.path, versions.get(t.path) || 0);
            return snap(t.path);
          },
          set: (r, d) => ops.push(['set', r.path, d]), create: (r, d) => ops.push(['create', r.path, d]),
          update: (r, d) => ops.push(['update', r.path, d]), delete: r => ops.push(['delete', r.path])
        };
        const result = await fn(tx);
        if ([...seen].some(([p, v]) => (versions.get(p) || 0) !== v) || queries.some(([q, ids]) => run(q).docs.map(d => d.id).join() !== ids)) continue;
        for (const [op, path] of ops) if (op === 'create' && docs.has(path)) throw Object.assign(new Error('exists'), { code: 6 });
        for (const [op, path, d] of ops) put(path, op === 'delete' ? undefined : op === 'update' ? { ...docs.get(path), ...d } : d);
        return result;
      }
      throw new Error('contention');
    }
  };
  return { db, docs, writes: () => writes };
}

// A tiny in-memory stand-in for the Firebase web SDK, served in place of gstatic.com by test_ui.py.
// It tests what index.html does with data; the security rules are tested separately in rules-test/.
const S = window.__fake ??= { docs: new Map(), subs: new Set(), auth: JSON.parse(sessionStorage.getItem('fakeUser') || 'null'),   // like Firebase, a session survives a reload
 authCb: null, log: [], uploads: [], n: 0, hold: false, held: [] };
class Ts { constructor(ms) { this.ms = ms; this.seconds = Math.floor(ms / 1000); } toDate() { return new Date(this.ms); } toMillis() { return this.ms; }
  static fromMillis(ms) { return new Ts(ms); } }
export { Ts as Timestamp };
export const initializeApp = () => ({}), getFirestore = () => ({}), getStorage = () => ({}), getAuth = () => ({});
export const serverTimestamp = () => ({ op: 'ts' }), increment = n => ({ op: 'inc', n }), deleteField = () => ({ op: 'del' });
export const arrayUnion = (...v) => ({ op: 'union', v }), arrayRemove = (...v) => ({ op: 'remove', v });
export const doc = (a, ...p) => { const path = (a.path ? [a.path, ...p] : p).join('/') || `${a.path}/auto${++S.n}`;
  const full = a.path && !p.length ? `${a.path}/auto${++S.n}` : path; return { path: full, id: full.split('/').pop() }; };
export const collection = (a, ...p) => ({ path: (a.path ? [a.path, ...p] : p).join('/') });
export const where = (f, op, v) => ({ where: [f, op, v] }), orderBy = f => ({ orderBy: f }), limit = n => ({ limit: n }), limitToLast = n => ({ limitToLast: n });
export const query = (c, ...parts) => ({ path: c.path, parts });
const snapDoc = path => { const d = S.docs.get(path); return { id: path.split('/').pop(), exists: () => d !== undefined, data: () => d && { ...d } }; };
function run(q) {
  let r = [...S.docs.keys()].filter(k => k.startsWith(q.path + '/') && k.split('/').length === q.path.split('/').length + 1);
  for (const p of q.parts || []) {
    if (p.where) { const [f, op, v] = p.where; r = r.filter(k => { const x = S.docs.get(k)[f]; return op === '==' ? x === v : op === '>=' ? x?.ms >= v.ms : x?.includes(v); }); }
    if (p.orderBy) r.sort((a, b) => S.docs.get(a)[p.orderBy].ms - S.docs.get(b)[p.orderBy].ms);
    if (p.limit) r = r.slice(0, p.limit);
    if (p.limitToLast) r = r.slice(-p.limitToLast);
  }
  return r;
}
const querySnap = (keys, changes = []) => ({ docs: keys.map(snapDoc), empty: !keys.length, docChanges: () => changes });
// The public card the server keeps (functions/profiles.js), derived here from the users record.
const card = u => u && Object.fromEntries(['uid', 'name', 'username', 'photo', 'about'].filter(k => typeof u[k] === 'string').map(k => [k, u[k]]));
// As the rules say: a person reads only their own users record and can never search that collection.
const denied = () => Object.assign(new Error('denied'), { code: 'permission-denied' });
export const getDoc = async r => {
  const [col, id] = r.path.split('/');
  if (col === 'users' && id !== S.auth?.uid) { (S.denied ??= []).push(r.path); throw denied(); }
  if (col === 'profiles') { const d = card(S.docs.get('users/' + id)); return { id, exists: () => !!d, data: () => d && { ...d } }; }
  return snapDoc(r.path);
};
export const getDocs = async q => { if (q.path === 'users') { (S.denied ??= []).push(q.path); throw denied(); } return querySnap(run(q)); };
function findUser(text) {
  const uid = text.includes('@') && text.indexOf('@') > 0
    ? [...S.docs.keys()].find(k => k.startsWith('users/') && S.docs.get(k).email === text)?.slice(6)
    : S.docs.get('usernames/' + text.replace(/^@/, ''))?.uid;
  return { data: { user: card(S.docs.get('users/' + uid)) || null } };
}
function emit(sub) {
  if (sub.ref.path.split('/').length % 2 === 0 && !sub.ref.parts) {
    // زي Firestore الحقيقي: مستمع المستند ما يشتغلش إلا لو المستند اتغير
    const now = JSON.stringify(S.docs.get(sub.ref.path)) ?? 'missing';
    if (sub.last === now) return;
    sub.last = now; return sub.cb(snapDoc(sub.ref.path));
  }
  const keys = run(sub.ref), now = new Map(keys.map(k => [k, JSON.stringify(S.docs.get(k))])), changes = [];
  for (const [k, v] of now) if (!sub.prev.has(k)) changes.push({ type: 'added', doc: snapDoc(k) }); else if (sub.prev.get(k) !== v) changes.push({ type: 'modified', doc: snapDoc(k) });
  for (const k of sub.prev.keys()) if (!now.has(k)) changes.push({ type: 'removed', doc: snapDoc(k) });
  if (sub.first || changes.length) { sub.first = false; sub.prev = now; sub.cb(querySnap(keys, changes)); }
}
const flush = () => queueMicrotask(() => [...S.subs].forEach(emit));
S.T = ms => new Ts(ms);
S.poke = () => flush();
S.receive = (path, data) => { if (data.createdAt?.ms) data.createdAt = new Ts(data.createdAt.ms); S.docs.set(path, data); flush(); };
export const onSnapshot = (ref, cb) => { const sub = { ref, cb, prev: new Map(), first: true }; S.subs.add(sub); queueMicrotask(() => S.subs.has(sub) && emit(sub)); return () => S.subs.delete(sub); };
function apply(path, data, merge) {
  const out = merge ? structuredClonePlain(S.docs.get(path) || {}) : {};
  for (const [key, v] of Object.entries(data)) {
    const parts = key.split('.'); let o = out; while (parts.length > 1) { const p = parts.shift(); o = o[p] = { ...(o[p] || {}) }; }
    const k = parts[0];
    if (v?.op === 'ts') o[k] = new Ts(Date.now()); else if (k === 'joinedAt' && v && !v.op) o[k] = Object.fromEntries(Object.keys(v).map(u => [u, new Ts(Date.now())])); else if (v?.op === 'inc') o[k] = (o[k] || 0) + v.n; else if (v?.op === 'del') delete o[k];
    else if (v?.op === 'union') o[k] = [...new Set([...(o[k] || []), ...v.v])]; else if (v?.op === 'remove') o[k] = (o[k] || []).filter(x => !v.v.includes(x)); else o[k] = v;
  }
  S.docs.set(path, out); S.log.push({ path, data, merge }); flush();
  // test_calls.py: two pages share the call records
  if (path.startsWith('calls/')) window.__sync?.(path, JSON.parse(JSON.stringify(out)));
}
const structuredClonePlain = o => ({ ...o });
export const setDoc = async (r, d) => apply(r.path, d, false);
export const updateDoc = async (r, d) => apply(r.path, d, true);
export const addDoc = async (c, d) => { const r = doc(c); apply(r.path, d, false); return r; };
export const deleteDoc = async r => { S.docs.delete(r.path); flush(); };
export const writeBatch = () => { const ops = []; return { set: (r, d) => ops.push([r, d, false]), update: (r, d) => ops.push([r, d, true]), delete: r => ops.push([r, null, 'delete']), commit: async () => ops.forEach(([r, d, m]) => { if (m !== 'delete') return apply(r.path, d, m); S.docs.delete(r.path); flush(); }) }; };
export const ref = (s, path) => ({ path });
export const uploadBytesResumable = (r, blob, meta) => { const task = { snapshot: { ref: r }, on: (e, progress, fail, done) => { S.uploads.push({ path: r.path, meta }); S.hold ? S.held.push(done) : queueMicrotask(done); } }; return task; };
export const getDownloadURL = async r => `https://firebasestorage.googleapis.com/v0/b/x/o/${encodeURIComponent(r.path)}?alt=media`;
export const onAuthStateChanged = (a, cb) => { S.authCb = cb; queueMicrotask(() => cb(S.auth)); };
export const signOut = async () => { sessionStorage.removeItem('fakeUser'); S.auth = null; S.authCb(null); };
export const signInWithEmailAndPassword = async () => ({ user: S.auth }), createUserWithEmailAndPassword = async () => ({ user: {} });
export const updateProfile = async () => {}, sendEmailVerification = async () => {}, sendPasswordResetEmail = async () => {}, reauthenticateWithCredential = async () => {}, updatePassword = async () => {};
export const EmailAuthProvider = { credential: () => ({}) };
export const getMessaging = () => ({}), getToken = async () => '', deleteToken = async () => {}, isSupported = async () => false;

// Callable functions: handed to the test's server (test_push.py), if there is one.
export const getFunctions = () => ({});
export const httpsCallable = (f, name) => async data => {
  if (name === 'findUser') return findUser(data.text);
  const r = await window.__server(name, data, S.auth && S.auth.uid);
  if (r.error) throw Object.assign(new Error(r.error), { code: r.error });
  return { data: r.result };
};

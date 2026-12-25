// A small per-instance brake, kept in memory (it costs no database reads). Together with
// maxInstances it bounds how much work a flood can cause; it does not replace authentication.
export function createLimiter({ perKey, total, windowMs = 60_000, now = Date.now }) {
  let start = now(), count = 0;
  const keys = new Map();
  return function allow(key) {
    if (now() - start >= windowMs) { start = now(); count = 0; keys.clear(); }
    const used = keys.get(key) || 0;
    if (used >= perKey || count >= total) return false;   // a refused call does not consume the total
    keys.set(key, used + 1);
    count++;
    return true;
  };
}

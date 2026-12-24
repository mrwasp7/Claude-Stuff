// Altar songs: serves the page and keeps the shared song list.
// Bindings: DB (D1 database), TEAM_KEY (secret, 20+ characters; it is the part after # in the team link).
import PAGE from './page.html';
import ICON from './icon.png';

const TEXT = {title: 200, cat: 40, also: 40, key: 40, bpm: 12, ts: 12, tsFrom: 60, tsHint: 12, author: 400, tags: 1000, used: 30, note: 2000, why: 500, q: 3000, hint: 40, src: 40};
const CUE = {name: 200, cat: 40, ts: 12, tag: 500, chords: 1000, numbers: 1000, key: 12};
const HEAD = {
  'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
};
const json = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store'}});
class Bad extends Error { constructor(status) { super('bad request'); this.status = status; } }

function text(v, max) {
  if (typeof v !== 'string') throw new Bad(400);
  if (v.length > max) throw new Bad(413);
  return v;
}
// Only known fields, of the right type and size, reach the database.
function clean(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Bad(400);
  const r = {};
  for (const [k, v] of Object.entries(o)) {
    if (Object.hasOwn(TEXT, k)) r[k] = text(v, TEXT[k]);
    else if (k === 'guess' || k === 'removed') r[k] = !!v;
    else if (k === 'cues') {
      if (!Array.isArray(v)) throw new Bad(400);
      if (v.length > 30) throw new Bad(413);
      r.cues = v.map(c => Object.fromEntries(Object.entries(c || {}).filter(([f]) => Object.hasOwn(CUE, f)).map(([f, x]) => [f, text(x, CUE[f])])));
    } else throw new Bad(400);
  }
  if ('title' in r && !r.title.trim()) throw new Bad(400);
  return r;
}
async function allowed(req, key) {
  if (!key || key.length < 20) return false;
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([h(req.headers.get('authorization') || ''), h('Bearer ' + key)]);
  return a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0;
}
let ready;
const tables = db => ready ??= db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS songs (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)'),
  db.prepare('CREATE INDEX IF NOT EXISTS songs_rev ON songs (rev)'),
  // The song as it was before each change, so a bad edit can be recovered.
  db.prepare('CREATE TABLE IF NOT EXISTS history (n INTEGER PRIMARY KEY, id TEXT NOT NULL, at TEXT NOT NULL, by TEXT NOT NULL, data TEXT NOT NULL)'),
]).catch(e => { ready = null; throw e; });
const NEXT = '(SELECT COALESCE(MAX(rev), 0) + 1 FROM songs)';
const row = r => ({id: r.id, rev: r.rev, data: JSON.parse(r.data)});

async function api(req, url, env) {
  if (!await allowed(req, env.TEAM_KEY)) return json({error: 'key'}, 401);
  const db = env.DB, path = url.pathname.slice(5);
  await tables(db);
  if (req.method === 'GET' && path === 'songs') {
    const since = Math.max(0, parseInt(url.searchParams.get('since')) || 0);
    const [rows, top] = await db.batch([db.prepare('SELECT id, rev, data FROM songs WHERE rev > ? ORDER BY rev').bind(since), db.prepare('SELECT COALESCE(MAX(rev), 0) AS rev FROM songs')]);
    return json({rev: top.results[0].rev, rows: rows.results.map(row)});
  }
  if (req.method !== 'POST') return json({error: 'method'}, 405);
  const body = await req.text();
  if (body.length > 2e6) throw new Bad(413);
  let b; try { b = JSON.parse(body); } catch { throw new Bad(400); }
  if (path === 'import') { // fills an empty list, never overwrites one
    const list = Object.entries(b.songs || {}).map(([id, d]) => { if (!/^[a-z0-9]{1,40}$/.test(id)) throw new Bad(400); return {id, d: clean(d)}; });
    const r = await db.prepare("INSERT INTO songs (id, rev, data) SELECT json_extract(value, '$.id'), 1, json_extract(value, '$.d') FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM songs)").bind(JSON.stringify(list)).run();
    return json({added: r.meta.changes ? list.length : 0});
  }
  const id = (/^song\/([a-z0-9]{1,40})$/.exec(path) || [])[1];
  if (!id) return json({error: 'path'}, 404);
  const at = new Date().toISOString(), by = text(b.by ?? '', 60), set = clean(b.set);
  if (b.isNew && !set.title) throw new Bad(400);
  const data = JSON.stringify({...set, at, by});
  const [, w] = await db.batch([
    db.prepare('INSERT INTO history (id, at, by, data) SELECT id, ?, ?, data FROM songs WHERE id = ?').bind(at, by, id),
    b.isNew
      ? db.prepare(`INSERT INTO songs (id, rev, data) VALUES (?, ${NEXT}, ?) ON CONFLICT (id) DO UPDATE SET rev = ${NEXT}, data = excluded.data RETURNING id, rev, data`).bind(id, data)
      : db.prepare(`UPDATE songs SET rev = ${NEXT}, data = json_patch(data, ?) WHERE id = ? RETURNING id, rev, data`).bind(data, id),
  ]);
  return w.results.length ? json(row(w.results[0])) : json({error: 'missing'}, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, url, env); }
      catch (e) { if (e instanceof Bad) return json({error: 'invalid'}, e.status); console.error(e); return json({error: 'server'}, 500); }
    }
    if (url.pathname === '/') return new Response(PAGE, {headers: {...HEAD, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache'}});
    if (url.pathname === '/icon.png') return new Response(ICON, {headers: {'content-type': 'image/png', 'cache-control': 'max-age=86400'}});
    return new Response('Not found', {status: 404});
  },
};

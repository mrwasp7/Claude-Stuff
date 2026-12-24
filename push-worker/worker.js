// Relay for the "Until you're here" app (docs/us). Runs as a free Cloudflare Worker.
//  - sends Web Push notifications the page asks for
//  - every 5 minutes (cron "*/5 * * * *"): announces 7 AM love notes, follows the plane on
//    travel days, and checks the shared Bible journal in Notion for new entries
// Trip dates and flights live in the private database, never in this repo.
//
// Before deploying, fill in the placeholders (the filled copy is not kept in the repo) and
// add a secret named NOTION_TOKEN (a read-only Notion integration shared with the journal).
// Health check: open https://<worker>/?check=<room>
const ROOM = '__ROOM__';
const VAPID = __VAPID__; // {jwk:{kty,crv,x,y,d}, pub:'base64url'}
const NOTION_DB = '__NOTION_DB__';
const NOTION_PAGE = '__NOTION_PAGE__';
const AUTHORS = __AUTHORS__; // Notion author name -> 'him' | 'her'
const DB = 'https://jw-countdown-default-rtdb.firebaseio.com';
const ORIGIN = 'https://mrwasp7.github.io';
const CRON = '*/5 * * * *';
const PUSH_HOSTS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
const NAMES = {her: ['princesa', 'baby girl', 'mi amor', 'mi vida'], him: ['babyboy', 'babyboy', 'Superman', 'honey', 'my love']};
const HEART = {him: '💜', her: '🧡'};
const ZONE = {her: 'America/Chicago', him: 'America/Los_Angeles'};
const AIR = {SMF: {lat: 38.6954, lon: -121.5908, tz: 'America/Los_Angeles'}, DFW: {lat: 32.8998, lon: -97.0403, tz: 'America/Chicago'}};
const MIN = 60000, HOUR = 3600000;

const enc = new TextEncoder();
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

// VAPID (RFC 8292): ES256-signed JWT for the push service
export async function vapidHeader(endpoint, vapid = VAPID) {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({typ: 'JWT', alg: 'ES256'})));
  const body = b64u(enc.encode(JSON.stringify({aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: ORIGIN})));
  const key = await crypto.subtle.importKey('jwk', vapid.jwk, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']);
  const sig = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key, enc.encode(head + '.' + body));
  return 'vapid t=' + head + '.' + body + '.' + b64u(sig) + ', k=' + vapid.pub;
}

// Message encryption (RFC 8291, aes128gcm)
export async function encrypt(sub, text) {
  const ua = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const eph = await crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, {name: 'ECDH', namedCurve: 'P-256'}, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({name: 'ECDH', public: uaKey}, eph.privateKey, 256));
  const prkKey = await hmac(auth, ecdh);
  const ikm = await hmac(prkKey, cat(enc.encode('WebPush: info\0'), ua, as, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv: nonce}, key, cat(enc.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([as.length]), as, ct);
}

async function pushTo(to, msg) {
  const r = await fetch(DB + '/rooms/' + ROOM + '/push/' + to + '.json');
  const subs = (await r.json()) || {};
  let sent = 0;
  for (const [id, sub] of Object.entries(subs)) {
    try {
      if (!sub || !sub.endpoint || !sub.keys || !PUSH_HOSTS.test(new URL(sub.endpoint).hostname)) continue;
      const res = await fetch(sub.endpoint, {method: 'POST', headers: {
        Authorization: await vapidHeader(sub.endpoint), 'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high'
      }, body: await encrypt(sub, JSON.stringify(msg))});
      if (res.status === 404 || res.status === 410) await fetch(DB + '/rooms/' + ROOM + '/push/' + to + '/' + id + '.json', {method: 'DELETE'});
      else if (res.ok) sent++;
    } catch (e) {}
  }
  return sent;
}

const other = w => w === 'him' ? 'her' : 'him';
const nick = w => NAMES[w][Math.floor(Math.random() * NAMES[w].length)];
const base = DB + '/rooms/' + ROOM;
async function db(method, path, body) {
  const r = await fetch(base + path + '.json', {method, body: body === undefined ? undefined : JSON.stringify(body)});
  if (!r.ok) throw new Error('database ' + r.status);
  return r.json();
}
// Take a one-time flag; false if it was already taken (so overlapping runs never send twice)
async function claim(path) {
  const r = await fetch(base + path + '.json', {headers: {'X-Firebase-ETag': 'true'}});
  if (!r.ok || (await r.json()) !== null) return false;
  const w = await fetch(base + path + '.json', {method: 'PUT', headers: {'if-match': r.headers.get('ETag')}, body: String(Date.now())});
  return w.ok;
}
function zoned(date, hour, tz) { // wall-clock hour on a date in a time zone -> timestamp
  const u = Date.parse(date + 'T' + String(hour).padStart(2, '0') + ':00:00Z');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'}).formatToParts(u).map(x => [x.type, x.value]));
  return u - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - u);
}
async function currentTrip() {
  const id = await db('GET', '/cur'); if (!id) return null;
  const t = await db('GET', '/trips/' + id); return t && t.out && t.back ? {id, t} : null;
}

// ----- 7 AM love notes -----
async function notes(now) {
  const c = await currentTrip(); if (!c) return;
  for (const day of c.t.days || []) for (const to of ['her', 'him']) {
    const at = zoned(day, 7, ZONE[to]); if (now < at || now - at > 2 * HOUR) continue;
    const from = other(to), n = await db('GET', '/td/' + c.id + '/notes/' + from + '/' + day);
    if (!n || !n.x || !await claim('/td/' + c.id + '/ann/' + to + '-' + day)) continue;
    await pushTo(to, {title: '💌 New love note', body: 'from ' + nick(from) + ' ' + HEART[from]});
  }
}

// ----- The plane -----
const FEEDS = {'adsb.fi': 'https://opendata.adsb.fi/api/v2/callsign/', 'adsb.lol': 'https://api.adsb.lol/v2/callsign/', 'airplanes.live': 'https://api.airplanes.live/v2/callsign/'};
async function ask(url) {
  const r = await fetch(url, {headers: {'User-Agent': 'personal-trip-tracker', Accept: 'application/json'}, signal: AbortSignal.timeout(6000)});
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json(); return j.ac || j.aircraft || [];
}
async function planes(cs) {
  for (const u of Object.values(FEEDS)) { try { const a = await ask(u + cs); if (a.length) return a; } catch (e) {} }
  return [];
}
function nm(a, b) { // great-circle distance, nautical miles
  const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 2 * 3440.065 * Math.asin(Math.sqrt(h));
}
export function step(prev, list, f, now) { // next known state of a flight, given what the feed shows
  const A = AIR[f.from], B = AIR[f.to], D = nm(A, B), L = Object.assign({s: 'sched'}, prev, {chk: now});
  const a = list.find(x => (x.flight || '').trim() === f.cs && typeof x.lat === 'number' && typeof x.lon === 'number' && (x.seen_pos || 0) < 180
    && nm(A, x) + nm(x, B) < D * 1.25 + 60); // same number on another route is not our plane
  if (a) {
    const dFrom = Math.round(nm(A, a)), dTo = Math.round(nm(a, B)), ground = a.alt_baro === 'ground', gs = a.gs || 0;
    if (!ground) {
      const v = dFrom < 150 ? Math.max(gs, 430) : Math.max(gs, 120); // climbing speed would make the estimate far too late
      Object.assign(L, {s: 'air', off: L.off || now, t: now, lat: a.lat, lon: a.lon, alt: typeof a.alt_baro === 'number' ? a.alt_baro : 0, gs, dFrom, dTo, eta: Math.round(now + dTo / v * HOUR + Math.min(12, dTo * .12) * MIN)});
    } else if (dTo < 8 && (L.s === 'air' || now > f.dep + 2 * HOUR)) Object.assign(L, {s: 'landed', on: now, off: L.off || f.dep, t: now});
    else if (dFrom < 8 && L.s !== 'air' && gs > 3) Object.assign(L, {s: 'taxi', t: now});
  } else if (L.s === 'air' && ((L.dTo < 60 && now - L.t > 8 * MIN && now > L.eta - 5 * MIN) || now > L.eta + 12 * MIN)) {
    Object.assign(L, {s: 'landed', on: Math.min(now, L.eta)}); // receivers often lose planes near the ground
  }
  return L;
}
async function flight(now, minGap) {
  const c = await currentTrip(); if (!c) return;
  for (const leg of ['out', 'back']) {
    const f = c.t[leg]; if (!f.cs || !AIR[f.from] || !AIR[f.to] || now < f.dep - 30 * MIN || now > f.arr + 5 * HOUR) continue;
    const root = '/td/' + c.id, prev = (await db('GET', root + '/live/' + leg)) || {};
    if (prev.s === 'landed' || now - (prev.chk || 0) < minGap) continue;
    const L = step(prev, await planes(f.cs), f, now);
    await db('PUT', root + '/live/' + leg, L);
    const st = await db('GET', root + '/status/' + leg), stage = st && typeof st.s === 'number' ? st.s : -1;
    const who = c.t.who, say = body => pushTo(other(who), {title: nick(who) + ' ' + HEART[who], body});
    const eta = L.eta && new Intl.DateTimeFormat('en-US', {timeZone: AIR[f.to].tz, hour: 'numeric', minute: '2-digit'}).format(L.eta);
    if (L.s === 'air' && stage < 3) { if (await claim(root + '/ann/air-' + leg)) { await db('PUT', root + '/status/' + leg, {s: 3, t: now}); await say('is in the air ✈️ Lands around ' + eta); } }
    if (L.s === 'air' && L.eta - now < 30 * MIN && await claim(root + '/ann/soon-' + leg)) await say('lands in about ' + Math.max(5, Math.round((L.eta - now) / MIN / 5) * 5) + ' minutes 🛬');
    if (L.s === 'landed' && stage < 4 && await claim(root + '/ann/on-' + leg)) { await db('PUT', root + '/status/' + leg, {s: 4, t: now}); await say('LANDED 🎉'); }
  }
}

// ----- Our Daily Word: only who, when, which passage and a link leave Notion -----
const plain = p => ((p && (p.title || p.rich_text)) || []).map(x => x.plain_text).join('').trim();
async function journal(token) {
  const r = await fetch('https://api.notion.com/v1/databases/' + NOTION_DB + '/query', {method: 'POST', headers: {Authorization: 'Bearer ' + token, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json'}, body: JSON.stringify({page_size: 20, sorts: [{timestamp: 'created_time', direction: 'descending'}]})});
  if (!r.ok) throw new Error('Notion ' + r.status);
  return (await r.json()).results.map(e => {
    const p = e.properties, made = Date.parse(e.created_time);
    return {id: e.id.replace(/-/g, ''), w: AUTHORS[(p.Author && p.Author.select || {}).name], ref: (plain(p.Entry) || plain(p.Scripture)).slice(0, 60), url: e.url,
      date: ((p.Date && p.Date.date || {}).start || e.created_time).slice(0, 10), made, edited: Date.parse(e.last_edited_time),
      full: ['1 · Apply It', '2 · Correlations', '3 · Etymology'].some(k => plain(p[k]))};
  }).filter(e => e.w && e.ref && e.full);
}
async function word(now, token) {
  if (!token) return;
  const all = await journal(token), next = {url: NOTION_PAGE};
  for (const w of ['him', 'her']) { const e = all.filter(x => x.w === w).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.made - a.made)[0]; if (e) next[w] = {ref: e.ref, date: e.date, url: e.url}; }
  const had = await db('GET', '/word');
  // Firebase returns keys sorted, so compare field by field
  const same = had && ['him', 'her'].every(w => ['ref', 'date', 'url'].every(k => (had[w] || {})[k] === (next[w] || {})[k]));
  if (!same) await db('PUT', '/word', next);
  if (!(await db('GET', '/wordann'))) { await db('PUT', '/wordann', Object.assign({start: now}, Object.fromEntries(all.map(e => [e.id, now])))); return; } // first run: nothing is news
  for (const e of all) {
    if (now - e.made > 36 * HOUR || now - e.edited < 3 * MIN) continue; // wait until they have stopped typing
    if (await claim('/wordann/' + e.id)) await pushTo(other(e.w), {title: nick(e.w) + ' ' + HEART[e.w], body: 'Our Daily Word: ' + e.ref + ' 📖'});
  }
}

async function check(token) {
  const out = [], t = async (n, f) => { try { out.push('✅ ' + n + ': ' + await f()); } catch (e) { out.push('❌ ' + n + ': ' + e.message); } };
  await t('Database', async () => { const c = await currentTrip(); if (!c) throw new Error('no trip yet'); return c.t.title; });
  for (const w of ['him', 'her']) await t('Notifications for ' + w, async () => { const n = Object.keys((await db('GET', '/push/' + w)) || {}).length; if (!n) throw new Error('no phones'); return n + ' device(s)'; });
  await t('Notion', async () => { if (!token) throw new Error('NOTION_TOKEN secret is missing'); return (await journal(token)).length + ' recent entries'; });
  await t('5-minute timer', async () => { const k = await db('GET', '/tick'); if (!k) throw new Error('has not run yet'); const m = Math.round((Date.now() - k) / MIN); if (m > 12) throw new Error('last ran ' + m + ' min ago'); return 'ran ' + m + ' min ago'; });
  for (const [n, u] of Object.entries(FEEDS)) await t('Flight data ' + n, async () => { await ask(u + 'AAL1'); return 'reachable'; });
  return out.join('\n');
}

const cors = {'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type'};
const clip = (s, n) => String(s || '').slice(0, n);

export default {
  async fetch(req, env = {}) {
    if (req.method === 'OPTIONS') return new Response(null, {headers: cors});
    if (req.method !== 'POST') {
      if (new URL(req.url).searchParams.get('check') !== ROOM) return new Response('ok', {headers: cors});
      return new Response(await check(env.NOTION_TOKEN), {headers: {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}});
    }
    let j; try { j = JSON.parse(await req.text()); } catch (e) { return new Response('bad json', {status: 400, headers: cors}); }
    if (j.room !== ROOM) return new Response('no', {status: 403, headers: cors});
    const json = o => new Response(JSON.stringify(o), {headers: Object.assign({'Content-Type': 'application/json'}, cors)});
    if (j.op === 'live') { try { await flight(Date.now(), 25000); } catch (e) {} return json({ok: 1}); }
    if (j.to !== 'him' && j.to !== 'her') return new Response('no', {status: 403, headers: cors});
    return json({sent: await pushTo(j.to, {title: clip(j.title, 80), body: clip(j.body, 200)})});
  },
  async scheduled(ev, env = {}) {
    if (ev.cron && ev.cron !== CRON) return; // ignore the first trip's old twice-a-day trigger
    const now = Date.now();
    for (const job of [() => db('PUT', '/tick', now), () => notes(now), () => flight(now, 25000), () => word(now, env.NOTION_TOKEN)]) { try { await job(); } catch (e) { console.log(e.message); } }
  }
};

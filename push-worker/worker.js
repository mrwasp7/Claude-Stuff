// Relay for the "Until you're here" app (docs/us). Runs as a free Cloudflare Worker.
//  - sends Web Push notifications the page asks for
//  - on its timer (cron "*/5 * * * *"), announces 7 AM love notes
// Trip dates live in the private database, never in this repo.
//
// Before deploying, fill in the placeholders (the filled copy is not kept in the repo).
// Health check: open https://<worker>/?check=<room>
const ROOM = '__ROOM__';
const VAPID = __VAPID__; // {jwk:{kty,crv,x,y,d}, pub:'base64url'}
const DB = 'https://jw-countdown-default-rtdb.firebaseio.com';
const ORIGIN = 'https://mrwasp7.github.io';
const PUSH_HOSTS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
const NAMES = {her: ['princesa', 'baby girl', 'mi amor', 'mi vida', 'baby', 'babe', 'my love', 'beautiful', 'dreamgirl'], him: ['babyboy', 'babyboy', 'Superman', 'honey', 'my love', 'huhun', 'silly billy']};
const HEART = {him: '💜', her: '🧡'};
const ZONE = {her: 'America/Chicago', him: 'America/Los_Angeles'};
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
async function currentTrip() { // the first trip that isn't over, as in the page
  const T = (await db('GET', '/trips')) || {}, now = Date.now();
  const id = Object.keys(T).filter(k => T[k] && T[k].out && T[k].back && now <= (T[k].cut || T[k].end + 48 * HOUR)).sort((a, b) => T[a].start - T[b].start)[0];
  return id ? {id, t: T[id]} : null;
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

async function check() {
  const out = [], t = async (n, f) => { try { out.push('✅ ' + n + ': ' + await f()); } catch (e) { out.push('❌ ' + n + ': ' + e.message); } };
  await t('Database', async () => { const c = await currentTrip(); if (!c) throw new Error('no upcoming trip'); return c.t.title; });
  for (const w of ['him', 'her']) await t('Notifications for ' + w, async () => { const n = Object.keys((await db('GET', '/push/' + w)) || {}).length; if (!n) throw new Error('no phones'); return n + ' device(s)'; });
  await t('Timer', async () => { const k = await db('GET', '/tick'); if (!k) throw new Error('has not run yet'); const m = Math.round((Date.now() - k) / MIN); if (m > 23 * 60) throw new Error('last ran ' + m + ' min ago'); return 'ran ' + m + ' min ago'; });
  return out.join('\n');
}

const cors = {'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type'};
const clip = (s, n) => String(s || '').slice(0, n);

export default {
  async fetch(req) {
    if (req.method === 'OPTIONS') return new Response(null, {headers: cors});
    if (req.method !== 'POST') {
      if (new URL(req.url).searchParams.get('check') !== ROOM) return new Response('ok', {headers: cors});
      return new Response(await check(), {headers: {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}});
    }
    let j; try { j = JSON.parse(await req.text()); } catch (e) { return new Response('bad json', {status: 400, headers: cors}); }
    if (j.room !== ROOM) return new Response('no', {status: 403, headers: cors});
    const json = o => new Response(JSON.stringify(o), {headers: Object.assign({'Content-Type': 'application/json'}, cors)});
    if (j.to !== 'him' && j.to !== 'her') return new Response('no', {status: 403, headers: cors});
    return json({sent: await pushTo(j.to, {title: clip(j.title, 80), body: clip(j.body, 200)})});
  },
  async scheduled() {
    const now = Date.now();
    for (const job of [() => db('PUT', '/tick', now), () => notes(now)]) { try { await job(); } catch (e) { console.log(e.message); } }
  }
};

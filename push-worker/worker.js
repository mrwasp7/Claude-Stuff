// Push relay for the "Until you're here" countdown (docs/us).
// Runs as a free Cloudflare Worker. The page asks it to send a notification;
// it looks up the recipient's iPhone subscriptions in Firebase and delivers a Web Push.
// A cron trigger ("0 13,15 * * *") also announces each morning love note at 7 AM.
//
// Fill these three in before deploying (the filled copy is not kept in the repo).
const ROOM = '__ROOM__';
const VAPID = __VAPID__; // {jwk:{kty,crv,x,y,d}, pub:'base64url'}
const DB = 'https://jw-countdown-default-rtdb.firebaseio.com';
const ORIGIN = 'https://mrwasp7.github.io';
const PUSH_HOSTS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
const NAMES = {her: ['princesa', 'baby girl', 'mi amor', 'mi vida'], him: ['babyboy', 'babyboy', 'Superman', 'honey', 'my love']};
const DAYS = {13: 'Sunday', 14: 'Monday', 15: 'Tuesday', 16: 'Wednesday', 17: 'Thursday', 18: 'Friday'};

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

const cors = {'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type'};
const clip = (s, n) => String(s || '').slice(0, n);

export default {
  async fetch(req) {
    if (req.method === 'OPTIONS') return new Response(null, {headers: cors});
    if (req.method !== 'POST') return new Response('ok', {headers: cors});
    let j; try { j = JSON.parse(await req.text()); } catch (e) { return new Response('bad json', {status: 400, headers: cors}); }
    if (j.room !== ROOM || (j.to !== 'him' && j.to !== 'her')) return new Response('no', {status: 403, headers: cors});
    const sent = await pushTo(j.to, {title: clip(j.title, 80), body: clip(j.body, 200), tag: clip(j.tag, 30)});
    return new Response(JSON.stringify({sent}), {headers: Object.assign({'Content-Type': 'application/json'}, cors)});
  },
  async scheduled(ev) {
    const d = new Date(ev.scheduledTime), day = d.getUTCDate(), h = d.getUTCHours();
    if (d.getUTCFullYear() !== 2026 || d.getUTCMonth() !== 11 || !DAYS[day]) return;
    const to = h === 13 ? 'her' : h === 15 ? 'him' : null; if (!to) return;
    const from = to === 'her' ? 'him' : 'her';
    const r = await fetch(DB + '/rooms/' + ROOM + '/notes/' + from + '/d' + day + '.json');
    const n = await r.json(); if (!n || !n.x) return;
    const nick = NAMES[from][Math.floor(Math.random() * NAMES[from].length)];
    await pushTo(to, {title: '💌 New love note', body: 'Your ' + DAYS[day] + ' morning note from ' + nick + ' just opened', tag: 'note'});
  }
};

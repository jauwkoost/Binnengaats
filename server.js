'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { Vloot } = require('./lib/vloot.js'), { Seinen } = require('./lib/seinen.js'), B = require('./lib/bronnen.js');

const E = process.env, DATA = E.DATA_MAP || path.join(__dirname, 'data'), PUB = path.join(__dirname, 'public');
fs.mkdirSync(DATA, { recursive: true });
const lees = (n, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, n), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') { console.error(n, 'is niet te lezen:', e.message); if (n !== 'vloot.json') fs.copyFileSync(path.join(DATA, n), path.join(DATA, n + '.kapot')); } return d; } };
const schrijf = (n, d) => { const p = path.join(DATA, n); fs.writeFileSync(p + '.nieuw', JSON.stringify(d), { mode: 0o600 }); fs.renameSync(p + '.nieuw', p); };

if (!fs.existsSync(path.join(DATA, 'vloot.json'))) fs.writeFileSync(path.join(DATA, 'vloot.json'), '{\n  "schepen": [],\n  "verberg": []\n}\n');
const lijst = lees('vloot.json', {}), seinen = new Seinen(lees('seinen.json', {}), { contact: E.CONTACT && 'mailto:' + E.CONTACT });
const vloot = new Vloot({ lijst: lijst.schepen, verberg: lijst.verberg, vaag: E.VISPLEK !== 'precies', bij: (s, n, o) => seinen.wissel(s, n, o) });
vloot.laad(lees('staat.json', null));
const bewaar = () => { schrijf('staat.json', vloot.bewaar()); schrijf('seinen.json', seinen.bewaar()); };
bewaar();

const stand = {}, hoor = m => vloot.hoor(m), stop = [];
if (E.OPENWATERS !== 'uit') stop.push(B.herhaal('openwaters', 3 * 60e3, () => B.openWaters(E.OPENWATERS_SLEUTEL), hoor, stand));
if (E.AISHUB_SLEUTEL) stop.push(B.herhaal('aishub', 2 * 60e3, () => B.aishub(E.AISHUB_SLEUTEL), hoor, stand));
setInterval(() => seinen.kijk(vloot.schepen.values()), 60e3);
setInterval(() => { vloot.ruim(); bewaar(); }, 5 * 60e3);
fs.watchFile(path.join(DATA, 'vloot.json'), { interval: 10e3 }, () => { const l = lees('vloot.json', null); if (l) { vloot.zetLijst(l.schepen, l.verberg); console.log('vloot.json opnieuw gelezen'); } });

const SOORT = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const VEILIG = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'SAMEORIGIN', 'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:" };
const geef = (q, r, code, soort, b, kop = {}) => {
  b = Buffer.from(b); const zip = b.length > 1400 && !/png|woff/.test(soort) && /\bgzip\b/.test(q.headers['accept-encoding'] || '');
  if (zip) b = zlib.gzipSync(b);
  r.writeHead(code, { ...VEILIG, 'content-type': soort, 'content-length': b.length, vary: 'accept-encoding', ...(zip && { 'content-encoding': 'gzip' }), ...kop }); r.end(q.method === 'HEAD' ? undefined : b);
};
const json = (q, r, code, d) => geef(q, r, code, 'application/json', JSON.stringify(d), { 'cache-control': 'no-store' });
const inhoud = (q, max) => new Promise((ja, nee) => {
  const d = []; let n = 0;
  q.on('data', c => { n += c.length; if (n > max) { nee(Object.assign(new Error('te groot'), { code: 413 })); q.destroy(); } else d.push(c); });
  q.on('end', () => { try { let b = Buffer.concat(d); if (q.headers['content-encoding'] === 'gzip') b = zlib.gunzipSync(b, { maxOutputLength: max * 10 }); ja(JSON.parse(b)); } catch { nee(Object.assign(new Error('geen geldige JSON'), { code: 400 })); } });
  q.on('error', nee);
});
const hash = s => crypto.createHash('sha256').update(String(s)).digest();
const magOntvanger = q => { const m = /^Basic (.+)$/.exec(q.headers.authorization || ''), w = m && Buffer.from(m[1], 'base64').toString().split(':').slice(1).join(':'); return !!E.ONTVANGER_WACHTWOORD && !!w && crypto.timingSafeEqual(hash(w), hash(E.ONTVANGER_WACHTWOORD)); };
let cache = { t: 0 };

const server = http.createServer(async (q, r) => {
  try {
    const u = new URL(q.url, 'http://x'), lezen = q.method === 'GET' || q.method === 'HEAD';
    if (u.pathname === '/api/vloot' && lezen) {
      const sinds = Math.max(0, Number(u.searchParams.get('sinds')) || 0);
      if (sinds) return json(q, r, 200, { nu: Date.now(), schepen: vloot.uit(sinds) });
      if (Date.now() - cache.t > 20e3) cache = { t: Date.now(), d: { nu: Date.now(), schepen: vloot.uit() } };
      return json(q, r, 200, { ...cache.d, sleutel: seinen.sleutels.publicKey });
    }
    if (u.pathname === '/api/seintjes' && q.method === 'POST') { const ok = seinen.zet(await inhoud(q, 40e3)); return json(q, r, ok ? 200 : 400, { ok }); }
    if (u.pathname === '/api/ontvanger' && q.method === 'POST') {
      if (!magOntvanger(q)) return json(q, r, 401, { fout: 'wachtwoord klopt niet' });
      const m = B.leesOntvanger(await inhoud(q, 5e6)); let n = 0; for (const x of m) if (hoor(x)) n++;
      stand.ontvanger = { ok: true, t: Date.now(), ontvangen: m.length, urker: n }; return json(q, r, 200, { ok: true });
    }
    if (u.pathname === '/api/gezond' && lezen) return json(q, r, 200, { ok: true, schepen: vloot.schepen.size, bronnen: stand });
    if (!lezen) return json(q, r, 405, { fout: 'niet toegestaan' });
    const f = path.normalize(path.join(PUB, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
    if (!f.startsWith(PUB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return geef(q, r, 404, 'text/plain; charset=utf-8', 'Niet gevonden');
    let b = fs.readFileSync(f); const x = path.extname(f);
    if (x === '.html') b = String(b).replace('<html lang="nl">', '<html lang="nl" data-echt>');
    geef(q, r, 200, SOORT[x] || 'application/octet-stream', b, { 'cache-control': x === '.woff2' || x === '.png' ? 'public, max-age=604800' : 'no-cache' });
  } catch (e) { if (!r.headersSent) json(q, r, e.code === 413 || e.code === 400 ? e.code : e instanceof URIError ? 400 : 500, { fout: typeof e.code === 'number' ? e.message : 'er ging iets mis' }); if (typeof e.code !== 'number' && !(e instanceof URIError)) console.error(e); }
});
server.listen(Number(E.POORT) || 3000, () => console.log('Binnengaats luistert op', server.address().port));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { stop.forEach(f => f()); bewaar(); process.exit(0); });

'use strict';
const test = require('node:test'), assert = require('node:assert');
const { Vloot, UUR, MIN } = require('../lib/vloot.js'), { HAVEN, naar, lengte, mijl } = require('../public/havens.js');
const B = require('../lib/bronnen.js'), { Seinen } = require('../lib/seinen.js');
const T0 = Date.UTC(2026, 11, 28);
// Vaart een lijst punten af met vaste snelheid, om de 5 minuten een bericht
function vaar(v, m, pts, kn, t, ruis = 0) {
  for (let i = 1; i < pts.length; i++) {
    const d = mijl(pts[i - 1], pts[i]), n = Math.max(1, Math.round(d / kn * 12));
    for (let k = 1; k <= n; k++) { t += 5 * MIN; v.hoor({ ...m, lon: pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k / n, lat: pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k / n, sog: kn + ruis * (k % 3 - 1), t }, t); }
  }
  return t;
}
const reis = (haven, vaag = true) => {
  const w = [], v = new Vloot({ vaag, bij: (s, n, o) => w.push([n, o, s.t, s.eta]) }), H = HAVEN[haven], m = { mmsi: 244123456, naam: 'UK-501 TESTSCHIP', type: 30 };
  let t = T0; v.hoor({ ...m, lon: H.p[0], lat: H.p[1], sog: 0, t }, t);
  const g = [4.7, 54.1]; t = vaar(v, m, [H.p, ...H.r, g], 10, t, .5);
  t = vaar(v, m, [g, [4.9, 54.2], [4.6, 54.15], [4.9, 54.1], [4.6, 54.05], [4.8, 54.12]], 4, t, .5);
  const keer = t; t = vaar(v, m, naar([4.8, 54.12], haven), 10, t, .5);
  for (let i = 0; i < 12; i++) { t += 5 * MIN; v.hoor({ ...m, lon: H.p[0], lat: H.p[1], sog: 0, t }, t); }
  return { v, w, t, keer };
};
for (const h of ['Harlingen', 'Urk', 'Den Helder', 'Lauwersoog']) test('hele reis via ' + h, () => {
  const { v, w, keer } = reis(h), n = w.map(x => x[0]), s = [...v.schepen.values()][0];
  assert.equal(n[0], 'binnen'); assert.equal(n.at(-1), 'binnen'); assert.ok(n.includes('vist'));
  const th = w.filter(x => x[0] === 'thuis'); assert.ok(th.length, n.join());
  const laatste = th.at(-1); assert.ok(laatste[2] - keer < 2 * UUR, 'herkent de thuisreis op tijd');
  assert.ok(Math.abs(laatste[3] - w.at(-1)[2]) < .75 * UUR, 'verwachte tijd klopt ongeveer');
  assert.equal(s.log.at(-1)[2], h); assert.equal(th.length, 1, n.join());
});
test('uitvaren telt niet als thuisreis', () => { const { w } = reis('Harlingen'); assert.ok(w.findIndex(x => x[0] === 'vist') < w.findIndex(x => x[0] === 'thuis')); });
test('visplek blijft vaag, haven niet', () => {
  const v = new Vloot(), t = Date.now(); v.hoor({ mmsi: 244000001, naam: 'UK 7', lon: 4.7012, lat: 54.1034, sog: 4, t }, t); v.hoor({ mmsi: 244000002, naam: 'UK 8', lon: 5.405, lat: 53.176, sog: 0, t }, t);
  const [a, b] = v.uit(); assert.ok(a.ongeveer && a.lon >= 4.5 && a.lon < 4.75 && a.lat >= 54 && a.lat < 54.25);
  const w = new Vloot(); w.hoor({ mmsi: 244000001, naam: 'UK 7', lon: 4.52, lat: 54.22, sog: 4, t }, t); assert.deepEqual([w.uit()[0].lon, w.uit()[0].lat], [a.lon, a.lat]); assert.deepEqual([b.lon, b.ongeveer], [5.405, false]);
  assert.ok(!JSON.stringify(v.uit()).includes('4.701'));
});
test('alleen Urkers, vaste lijst en verbergen', () => {
  const v = new Vloot({ lijst: [{ mmsi: 211000001, nr: 'UK 900', naam: 'Onder Duitse vlag' }], verberg: [244000009] }), h = (mmsi, naam, type) => v.hoor({ mmsi, naam, type, lon: 5, lat: 53.4, sog: 5, t: T0 }, T0);
  assert.equal(h(244000003, 'UKKEPUK', 30), false); assert.equal(h(244000004, 'HD 12', 30), false); assert.equal(h(244000005, 'UK 12', 70), false); assert.equal(h(244000009, 'UK 9', 30), false);
  assert.equal(h(244000006, 'UK143<b>', 30), true); assert.equal(h(211000001, 'NC 300', 30), true);
  assert.deepEqual(v.uit().map(s => s.nr), ['UK 143', 'UK 900']); assert.ok(!JSON.stringify(v.uit()).includes('<b>'));
});
test('onmogelijke sprong en oude berichten vallen weg', () => {
  const v = new Vloot(), m = { mmsi: 244000001, naam: 'UK 7', sog: 5 }; v.hoor({ ...m, lon: 5, lat: 53.4, t: T0 }, T0); v.hoor({ ...m, lon: 8, lat: 55, t: T0 + MIN }, T0 + MIN); v.hoor({ ...m, lon: 5.1, lat: 53.4, t: T0 - MIN }, T0);
  assert.deepEqual([...v.schepen.values()][0].p, [5, 53.4]);
});
test('leest de drie bronnen', () => {
  const a = B.leesOpenWaters({ features: [{ geometry: { coordinates: [5, 53] }, properties: { mmsi: 1, name: 'UK 1', sog: 3, position_at: '2026-12-29T10:00:00Z' } }] })[0]; assert.equal(a.lat, 53); assert.equal(a.t, Date.UTC(2026, 11, 29, 10));
  const b = B.leesAishub([{ ERROR: false }, [{ MMSI: 1, TIME: '2026-12-29 10:00:00 GMT', LONGITUDE: 5, LATITUDE: 53, SOG: 102.3, NAME: 'X', A: 20, B: 10 }]])[0]; assert.equal(b.t, Date.UTC(2026, 11, 29, 10)); assert.equal(b.sog, null); assert.equal(b.lengte, 30);
  assert.throws(() => B.leesAishub([{ ERROR: true, ERROR_MESSAGE: 'Too frequent requests!' }]));
  const c = B.leesOntvanger({ msgs: [{ mmsi: 1, lat: 53, lon: 5, speed: 6.8, rxtime: '20261229100000' }] })[0]; assert.equal(c.t, Date.UTC(2026, 11, 29, 10));
});
test('seintjes: alleen volgers, elke soort een keer, dode abonnees weg', async () => {
  const uit = []; const s = new Seinen({}, { zend: async (sub, b) => { if (sub.endpoint.includes('dood')) throw { statusCode: 410 }; uit.push(JSON.parse(b).tekst); } });
  const abo = (n, volg) => ({ sub: { endpoint: 'https://fcm.googleapis.com/' + n, keys: { p256dh: 'a', auth: 'b' } }, volg });
  assert.ok(s.zet(abo('a', { 244000001: { keer: true, kade: true } }))); assert.ok(s.zet(abo('dood', { 244000001: { keer: true } })));
  assert.equal(s.zet({ sub: { endpoint: 'https://intern.lokaal/', keys: { p256dh: 'a', auth: 'b' } }, volg: { 244000001: {} } }), false);
  const nu = Date.now(), sch = { mmsi: 244000001, nr: 'UK 1', t: nu, eta: nu + UUR, log: [[nu, 'thuis', 'Urk']] };
  await s.wissel(sch, 'thuis', 'vist', nu); await s.wissel(sch, 'thuis', 'uit', nu + MIN); assert.equal(uit.length, 1); assert.equal(s.abos.size, 1);
  assert.ok(s.zet(abo('a', {}))); assert.equal(s.abos.size, 0);
});

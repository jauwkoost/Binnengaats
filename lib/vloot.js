'use strict';
// Houdt de vloot bij: wie, waar, en vooral of hij op huis aan gaat.
const { HAVEN, mijl, naar, lengte } = require('../public/havens.js');
const MIN = 60e3, UUR = 3600e3, DAG = 24 * UUR;
const URKER = /^UK[\s.\-]*0*(\d{1,3})(?!\d)[\s.\-]*(.*)$/i;
const KLEUR = ['#17356b', '#1d1f22', '#0f5a4a', '#7a1f26', '#1c5f93'];

const netjes = s => String(s || '').replace(/[@<>&"'`\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
const titel = s => s.toLowerCase().replace(/(^|[\s\-])\p{L}/gu, c => c.toUpperCase());

class Vloot {
  constructor({ lijst = [], verberg = [], vaag = true, dagen = 7, bij = () => {} } = {}) {
    this.schepen = new Map(); this.vaag = vaag; this.dagen = dagen; this.bij = bij;
    this.zetLijst(lijst, verberg);
  }
  zetLijst(lijst, verberg) {
    this.vast = new Map((lijst || []).map(v => [Number(v.mmsi), v]));
    this.verberg = new Set((verberg || []).map(Number));
    for (const m of this.verberg) this.schepen.delete(m);
  }
  // m: { mmsi, lat, lon, sog, cog, naam, type, lengte, t (ms), bron }
  hoor(m, nu = Date.now()) {
    const mmsi = Number(m.mmsi);
    if (!Number.isInteger(mmsi) || mmsi < 1e8 || mmsi > 999999999 || this.verberg.has(mmsi)) return false;
    let s = this.schepen.get(mmsi);
    const vast = this.vast.get(mmsi), naam = netjes(m.naam), u = URKER.exec(naam);
    if (!s) {
      if (!vast && !(u && (!m.type || Number(m.type) === 30 || Number(m.type) === 0))) return false;
      s = { mmsi, nr: '', naam: '', lengte: 0, spoor: [], log: [], t: 0 };
      this.schepen.set(mmsi, s);
    }
    if (vast) { s.nr = netjes(vast.nr); s.naam = netjes(vast.naam); }
    else if (u) { s.nr = 'UK ' + u[1]; if (u[2]) s.naam = titel(u[2]); }
    if (Number(m.lengte) > 5 && Number(m.lengte) < 200) s.lengte = Math.round(m.lengte);
    const lat = Number(m.lat), lon = Number(m.lon), t = Math.min(Number(m.t) || nu, nu);
    if (m.lat == null || m.lon == null || !(lat > 48 && lat < 62 && lon > -8 && lon < 14)) return true;
    if (t <= s.t || nu - t > 6 * UUR) return true;
    let sog = Number(m.sog); if (m.sog == null || !(sog >= 0 && sog < 40)) sog = null;
    const p = [lon, lat];
    if (s.p && t - s.t < 6 * UUR && mijl(s.p, p) > 3 + 30 * (t - s.t) / UUR) return true; // onmogelijke sprong
    if (sog == null) sog = s.p && t - s.t > 5 * MIN && t - s.t < 3 * UUR ? mijl(s.p, p) / ((t - s.t) / UUR) : s.sog || 0;
    Object.assign(s, { p, t, sog, bron: m.bron });
    if (sog >= 6) s.vaart = t;
    const l = s.spoor[s.spoor.length - 1];
    if (!l || t - l[0] >= 5 * MIN) s.spoor.push([t, +lon.toFixed(4), +lat.toFixed(4), +sog.toFixed(1)]);
    this.beoordeel(s);
    return true;
  }
  beoordeel(s) {
    const oud = s.log[s.log.length - 1], uit = this.staat(s, oud);
    if (uit.eta) s.eta = uit.eta; else delete s.eta;
    if (oud && oud[1] === uit.staat && (oud[2] || '') === (uit.haven || '')) return;
    // Alleen een andere bestemming is geen nieuwe gebeurtenis
    if (oud && oud[1] === uit.staat && uit.staat === 'thuis') { oud[2] = uit.haven; return; }
    s.log.push([s.t, uit.staat, uit.haven || '']);
    this.bij(s, uit.staat, oud ? oud[1] : null);
  }
  staat(s, oud) {
    for (const h in HAVEN) if (mijl(s.p, HAVEN[h].p) < 1.3 && s.sog < 2.5) return { staat: 'binnen', haven: h };
    const van = s.spoor.filter(q => q[0] >= s.t - 60 * MIN), gem = van.reduce((a, q) => a + q[3], 0) / (van.length || 1);
    const was = oud && oud[1] === 'thuis';
    // Vaart van het laatste kwartier telt voor de verwachte tijd
    const kort = s.spoor.filter(q => q[0] >= s.t - 15 * MIN), kn = Math.max(6, kort.reduce((a, q) => a + q[3], 0) / (kort.length || 1));
    // Wie net uit de haven komt en nog niet gevist heeft, gaat niet op huis aan
    let i = s.log.length - 1; while (i >= 0 && s.log[i][1] !== 'binnen') i--;
    const vertrok = i >= 0 ? s.log[i][2] : '', gevist = i < 0 || s.log.slice(i).some(l => l[1] === 'vist');
    // Lang stil buiten een bekende haven: gemeerd of ten anker
    if (gem < .5 && van.length > 3 && s.t - van[0][0] > 40 * MIN) return { staat: 'stil' };
    // Op huis aan: veertig minuten doorvaren en daarbij recht op een haven af
    // Alleen het stuk sinds de netten binnen zijn (vanaf 5,5 knoop) telt mee
    let b = s.spoor.length - 1; while (b > 0 && s.spoor[b - 1][3] >= 5.5 && s.spoor[b - 1][0] >= s.t - 75 * MIN) b--;
    const start = s.spoor[b], duur = start ? s.t - start[0] : 0;
    const gevaren = start ? s.spoor.filter(q => q[0] >= start[0]).reduce((a, q, i, r) => i ? a + mijl(r[i - 1].slice(1, 3), q.slice(1, 3)) : 0, 0) : 0;
    if (gevist && s.sog > 4 && duur >= 40 * MIN) {
      let best = null;
      const meer = s.p[0] > 5.04 && s.p[0] < 5.95 && s.p[1] > 52.25 && s.p[1] < 53.06; // achter de Afsluitdijk
      for (const h in HAVEN) {
        if (meer && h !== 'Urk' && h !== 'Den Oever') continue;
        const nu = lengte(naar(s.p, h)), toen = lengte(naar(start.slice(1, 3), h)), winst = (toen - nu) / (gevaren || 1);
        const score = winst - (oud && oud[2] === h && was ? -.08 : 0) + (h === vertrok ? .3 : 0) - nu / 2500;
        if (nu < 260 && winst > (was ? .5 : .8) && (!best || score > best.score)) best = { h, nu, score };
      }
      if (best) return { staat: 'thuis', haven: best.h, eta: s.t + best.nu / kn * UUR };
    }
    // Even vaart minderen (sluis, zeegat) verandert de thuisreis niet
    if (was && s.t - (s.vaart || s.t) < 90 * MIN && lengte(naar(s.p, oud[2])) < 60) {
      return { staat: 'thuis', haven: oud[2], eta: s.t + lengte(naar(s.p, oud[2])) / kn * UUR };
    }
    if (gem >= 6 || s.sog >= 7) return { staat: 'uit' };
    if (gem >= 1) return { staat: 'vist' };
    return { staat: !oud || oud[1] === 'binnen' || was ? 'uit' : oud[1] };
  }
  ruim(nu = Date.now()) {
    const grens = nu - this.dagen * DAG;
    for (const [m, s] of this.schepen) {
      s.spoor = s.spoor.filter(q => q[0] >= grens);
      while (s.log.length > 1 && s.log[1][0] < grens) s.log.shift();
      if (s.t < nu - 45 * DAG) this.schepen.delete(m);
    }
  }
  // Ver uit de kust tonen we een vak van een kwart graad, zodat een visplek geheim blijft
  toon(q, mmsi = 0) {
    if (!this.vaag) return [q[0], q[1]];
    let d = Infinity;
    for (const h in HAVEN) for (const r of [HAVEN[h].p, ...HAVEN[h].r]) d = Math.min(d, mijl(q, r));
    if (d < 25) return [q[0], q[1]];
    // Elk schip krijgt een eigen vaste plek in het vak, anders liggen ze op elkaar
    return [Math.floor(q[0] * 4) / 4 + .025 + (mmsi % 7) / 35, Math.floor(q[1] * 4) / 4 + .025 + (mmsi % 11) / 55].map(x => +x.toFixed(4));
  }
  uit(sinds = 0, nu = Date.now()) {
    const r = [];
    for (const s of this.schepen.values()) {
      if (!s.p) continue;
      const pt = []; let v = 0, vorig = '';
      for (const q of s.spoor) {
        if (q[0] <= sinds) continue;
        if (nu - q[0] > DAG && q[0] - v < 25 * MIN) continue; // ouder dan een dag: elk half uur
        const w = this.toon([q[1], q[2]], s.mmsi), k = w.join();
        if (k === vorig && q[0] - v < 2 * UUR) continue;
        pt.push([q[0], ...w]); v = q[0]; vorig = k;
      }
      const w = this.toon(s.p, s.mmsi);
      r.push({
        mmsi: s.mmsi, nr: s.nr || String(s.mmsi), naam: s.naam, lengte: s.lengte || 0, kleur: KLEUR[s.mmsi % KLEUR.length],
        t: s.t, lon: +w[0].toFixed(4), lat: +w[1].toFixed(4), ongeveer: w[0] !== s.p[0], sog: Math.round(s.sog),
        eta: s.eta || null, log: s.log, spoor: pt
      });
    }
    return r;
  }
  bewaar() { return { versie: 1, schepen: [...this.schepen.values()] }; }
  laad(d) { for (const s of (d && d.schepen) || []) if (!this.verberg.has(s.mmsi)) this.schepen.set(s.mmsi, s); }
}
module.exports = { Vloot, URKER, UUR, MIN, DAG };

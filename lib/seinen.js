'use strict';
// Seintjes: pushmeldingen naar telefoons die een schip volgen.
const webpush = require('web-push');
const PUSH = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)\//;
const klok = t => new Date(t).toLocaleTimeString('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' });
const te = h => (h === 'Urk' ? 'op Urk' : 'in ' + h);

class Seinen {
  constructor(d = {}, { zend, contact } = {}) {
    this.sleutels = d.sleutels || webpush.generateVAPIDKeys();
    this.abos = new Map((d.abos || []).map(a => [a.sub.endpoint, a]));
    this.gehad = d.gehad || {};
    if (!zend) webpush.setVapidDetails(contact || 'mailto:hallo@lambit.nl', this.sleutels.publicKey, this.sleutels.privateKey);
    this.zend = zend || ((sub, b) => webpush.sendNotification(sub, b, { TTL: 3600, timeout: 15000 }));
  }
  bewaar() { return { sleutels: this.sleutels, abos: [...this.abos.values()], gehad: this.gehad }; }
  zet(d) {
    const sub = d && d.sub, k = sub && sub.keys;
    if (!sub || typeof sub.endpoint !== 'string' || sub.endpoint.length > 1000 || !PUSH.test(sub.endpoint) || !k || typeof k.p256dh !== 'string' || typeof k.auth !== 'string' || k.p256dh.length > 200 || k.auth.length > 100) return false;
    const volg = {};
    for (const [m, w] of Object.entries(d.volg || {}).slice(0, 200)) if (/^\d{9}$/.test(m)) volg[m] = { keer: !!w.keer, uur: !!w.uur, kade: !!w.kade };
    if (!Object.keys(volg).length) { this.abos.delete(sub.endpoint); return true; }
    if (!this.abos.has(sub.endpoint) && this.abos.size >= 5000) return false;
    this.abos.set(sub.endpoint, { sub: { endpoint: sub.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } }, volg });
    return true;
  }
  async stuur(s, soort, tekst) {
    const b = JSON.stringify({ titel: s.nr + (s.naam ? ' ' + s.naam : ''), tekst, mmsi: s.mmsi });
    await Promise.all([...this.abos.values()].filter(a => a.volg[s.mmsi] && a.volg[s.mmsi][soort]).map(a => this.zend(a.sub, b).catch(e => {
      if (e.statusCode === 404 || e.statusCode === 410) this.abos.delete(a.sub.endpoint);
      else console.error('push', e.statusCode || e.message);
    })));
  }
  // Elke soort hooguit een keer per thuisreis, ook als de status even heen en weer springt
  mag(s, soort, nu) { const g = this.gehad[s.mmsi] || (this.gehad[s.mmsi] = {}); if (nu - (g[soort] || 0) < 20 * 3600e3) return false; g[soort] = nu; return true; }
  wissel(s, staat, vorige, nu = Date.now()) {
    if (nu - s.t > 3600e3 || !vorige) return;
    if (staat === 'thuis' && vorige !== 'binnen' && this.mag(s, 'keer', nu)) return this.stuur(s, 'keer', `Op huis aan. Rond ${klok(s.eta)} ${te(s.log[s.log.length - 1][2])}.`);
    if (staat === 'binnen' && this.mag(s, 'kade', nu)) return this.stuur(s, 'kade', `Is binnengaats, ${te(s.log[s.log.length - 1][2])}.`);
  }
  kijk(schepen, nu = Date.now()) {
    for (const s of schepen) {
      const l = s.log[s.log.length - 1];
      if (l && l[1] === 'thuis' && s.eta && nu - s.t < 1800e3 && s.eta - nu < 3600e3 && s.eta > nu && this.mag(s, 'uur', nu)) this.stuur(s, 'uur', `Nog ongeveer een uur. Rond ${klok(s.eta)} ${te(l[2])}.`);
    }
  }
}
module.exports = { Seinen, PUSH };

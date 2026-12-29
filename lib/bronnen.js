'use strict';
// Bronnen van scheepsposities. Elke bron roept hoor() aan met dezelfde velden.
const VAK = { zuid: 51.2, west: 1.5, noord: 57.2, oost: 9.4 };
const WIE = 'binnengaats/1.0 (+https://github.com/jauwkoost/Binnengaats)';
const tijd = v => { const t = Date.parse(v); return Number.isFinite(t) ? t : null; };

const leesOpenWaters = d => ((d && d.features) || []).filter(f => f && f.properties).map(f => {
  const e = f.properties, c = (f.geometry && f.geometry.coordinates) || [];
  return { mmsi: e.mmsi, naam: e.name, type: e.type, lon: c[0], lat: c[1], sog: e.sog, t: tijd(e.position_at) || tijd(e.seen), bron: e.source || 'openwaters', lengte: e.length };
}).filter(m => m.t);

const leesAishub = d => {
  if (!Array.isArray(d)) throw new Error('onverwacht antwoord');
  if (d[0] && d[0].ERROR) throw new Error(String(d[0].ERROR_MESSAGE || 'geweigerd').slice(0, 120));
  return (d[1] || []).map(e => ({
    mmsi: e.MMSI, naam: e.NAME, type: e.TYPE, lon: e.LONGITUDE, lat: e.LATITUDE, sog: e.SOG > 100 ? null : e.SOG,
    t: tijd(String(e.TIME).replace(' GMT', '').replace(' ', 'T') + 'Z'), lengte: (e.A || 0) + (e.B || 0), bron: 'aishub'
  })).filter(m => m.t);
};

// AIS-catcher stuurt { msgs: [...] }; bij gps-tijd staat rxtime als 20261229140500
const leesOntvanger = (d, nu = Date.now()) => ((d && Array.isArray(d.msgs) && d.msgs) || []).slice(0, 5000).map(e => {
  const r = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/.exec(String(e.rxtime || ''));
  const t = r ? Date.UTC(r[1], r[2] - 1, r[3], r[4], r[5], r[6]) : nu;
  return { mmsi: e.mmsi, naam: e.shipname, type: e.shiptype, lon: e.lon, lat: e.lat, sog: e.speed > 100 ? null : e.speed, t, lengte: (e.to_bow || 0) + (e.to_stern || 0), bron: 'ontvanger' };
});

const haal = async (url, kop = {}) => {
  const r = await fetch(url, { headers: { 'user-agent': WIE, accept: 'application/json', ...kop }, signal: AbortSignal.timeout(60e3) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
};
const openWaters = async (sleutel, vak = VAK) => leesOpenWaters(await haal(
  `https://ais.openwaters.io/v1/vessels?bbox=${vak.zuid},${vak.west},${vak.noord},${vak.oost}&max_age=30m`, sleutel ? { authorization: 'Bearer ' + sleutel } : {}));
const aishub = async sleutel => leesAishub(await haal(
  `https://data.aishub.net/ws.php?username=${encodeURIComponent(sleutel)}&format=1&output=json&compress=0&latmin=${VAK.zuid}&latmax=${VAK.noord}&lonmin=${VAK.west}&lonmax=${VAK.oost}&interval=30`));

// Herhaalt een bron; na een fout steeds langer wachten, tot een half uur
function herhaal(naam, om, pak, hoor, stand) {
  let fout = 0, klok;
  stand[naam] = { ok: null, t: null, ontvangen: 0, urker: 0 };
  const ronde = async () => {
    try {
      const m = await pak(); let n = 0; for (const x of m) if (hoor(x)) n++;
      fout = 0; stand[naam] = { ok: true, t: Date.now(), ontvangen: m.length, urker: n };
    } catch (e) {
      fout++; stand[naam] = { ...stand[naam], ok: false, fout: String(e.message).slice(0, 120) };
      console.error(new Date().toISOString(), naam, String(e.message).slice(0, 120));
    }
    klok = setTimeout(ronde, Math.min(30 * 60e3, om * 2 ** Math.min(fout, 5)));
  };
  ronde();
  return () => clearTimeout(klok);
}
module.exports = { VAK, leesOpenWaters, leesAishub, leesOntvanger, openWaters, aishub, herhaal };

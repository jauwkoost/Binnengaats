// Gedeeld door de server en de pagina. Posities als [lengte, breedte].
// r: route van de kade naar buiten; het laatste punt ligt buitengaats. rij: rijtijd naar Urk in uren.
(function (wereld) {
  const harl = [[5.31, 53.205], [5.2, 53.265], [5.135, 53.315], [5.02, 53.335], [4.93, 53.37]];
  const marsdiep = [[4.73, 52.98], [4.64, 52.965], [4.5, 52.94]];
  const HAVEN = {
    Urk: { p: [5.592, 52.662], r: [[5.53, 52.7], [5.38, 52.94], [5.335, 53.066], [5.33, 53.1], [5.33, 53.17], ...harl], rij: 0 },
    Harlingen: { p: [5.405, 53.176], r: harl, rij: 1.1 },
    'Den Oever': { p: [5.04, 52.938], r: [[4.99, 52.96], [4.87, 52.985], [4.79, 52.975], ...marsdiep], rij: 1.1 },
    'Den Helder': { p: [4.79, 52.965], r: marsdiep, rij: 1.4 },
    IJmuiden: { p: [4.585, 52.463], r: [[4.53, 52.466], [4.44, 52.49]], rij: 1.2 },
    Scheveningen: { p: [4.265, 52.099], r: [[4.2, 52.13]], rij: 1.5 },
    Stellendam: { p: [4.035, 51.83], r: [[3.97, 51.86], [3.8, 51.9]], rij: 2 },
    Vlissingen: { p: [3.6, 51.442], r: [[3.45, 51.41], [3.2, 51.45]], rij: 2.8 },
    Lauwersoog: { p: [6.2, 53.412], r: [[6.14, 53.435], [6.06, 53.47], [6.02, 53.51], [5.98, 53.57]], rij: 1.5 },
    Eemshaven: { p: [6.83, 53.455], r: [[6.76, 53.49], [6.62, 53.56], [6.4, 53.64]], rij: 1.7 },
    Thyborøn: { p: [8.215, 56.7], r: [[8.15, 56.71]], rij: 9 }
  };
  const mijl = (a, b) => {
    const x = (b[0] - a[0]) * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180), y = b[1] - a[1];
    return Math.hypot(x, y) * 60;
  };
  // Punten van p naar de kade. Dicht bij de vaste route (5 mijl) pakken we die daar op, anders eerst naar het zeegat.
  const naar = (p, haven) => {
    const H = HAVEN[haven], w = [H.p, ...H.r], c = Math.cos(p[1] * Math.PI / 180);
    let i = w.length - 1, best = 5;
    for (let k = 1; k < w.length; k++) {
      const a = w[k - 1], b = w[k], dx = (b[0] - a[0]) * c, dy = b[1] - a[1];
      const f = Math.max(0, Math.min(1, ((p[0] - a[0]) * c * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const d = mijl(p, [a[0] + (b[0] - a[0]) * f, a[1] + dy * f]);
      if (d < best && !(k === w.length - 1 && f === 1)) { best = d; i = k - 1; }
    }
    return [p, ...w.slice(0, i + 1).reverse()];
  };
  const lengte = r => r.slice(1).reduce((s, q, i) => s + mijl(r[i], q), 0);
  const uit = { HAVEN, mijl, naar, lengte };
  if (typeof module !== 'undefined') module.exports = uit; else wereld.HAVENS = uit;
})(this);

'use strict';
// Laat zien wat de gratis bron nu van de Urker vloot hoort: npm run proef
const { openWaters } = require('./lib/bronnen.js'), { URKER } = require('./lib/vloot.js');
openWaters(process.env.OPENWATERS_SLEUTEL).then(m => {
  const uk = m.filter(x => URKER.test(String(x.naam || '').trim()));
  const nl = m.filter(x => x.lat > 52.2 && x.lat < 53.8 && x.lon > 3.5 && x.lon < 7.2);
  console.log(`Schepen op de Noordzee en in Nederland: ${m.length}`);
  console.log(`Rond het IJsselmeer, de Wadden en Noord-Holland: ${nl.length}`);
  console.log(`Vissersschepen (type 30): ${m.filter(x => Number(x.type) === 30).length}`);
  console.log(`Urker kotters: ${uk.length}`);
  for (const x of uk.sort((a, b) => a.naam.localeCompare(b.naam))) console.log(`  ${x.naam.padEnd(22)} ${Number(x.lat).toFixed(2)} N ${Number(x.lon).toFixed(2)} O  ${x.sog ?? '?'} kn  ${new Date(x.t).toLocaleTimeString('nl-NL', { timeZone: 'Europe/Amsterdam' })}  ${x.bron}`);
}).catch(e => { console.error('Geen antwoord van Open Waters:', e.message); process.exit(1); });

# Binnengaats

Volg de Urker vloot op een zeekaart en krijg een seintje als een schip op huis aan gaat, over een uur aan de kade ligt of binnen is.

## Op de server zetten

```sh
git clone git@github.com:jauwkoost/Binnengaats.git /home/server/docker/binnengaats
sh /home/server/docker/binnengaats/installeren.sh
```

De app luistert op `127.0.0.1:8771` (te wijzigen in `.env`). In Caddy:

```
binnengaats.lambit.nl {
    reverse_proxy 127.0.0.1:8771
}
```

Bijwerken: `sh /home/server/docker/binnengaats/bijwerken.sh`

Meldingen werken alleen over https. Op een iPhone moet de app op het beginscherm staan.

## Waar komen de posities vandaan?

De bronnen werken naast elkaar; de nieuwste positie telt.

| Bron | Nodig | Instelling |
|---|---|---|
| Open Waters AIS | niets | staat aan |
| Eigen ontvanger | antenne en AIS-catcher | `ONTVANGER_WACHTWOORD` |
| AISHub | een gedeelde ontvanger | `AISHUB_SLEUTEL` |

Nagaan wat er nu te horen is: `docker compose exec binnengaats node proef.js`

Eigen ontvanger koppelen (wachtwoord staat in `.env`):

```sh
AIS-catcher -H https://binnengaats.lambit.nl/api/ontvanger userpwd binnengaats:WACHTWOORD gzip on interval 30
```

De bronnen hebben eigen voorwaarden. De bronvermelding onder de lijst moet blijven staan. Open Waters is gratis voor persoonlijk gebruik; voor commercieel gebruik is een betaald plan of een eigen ontvanger nodig.

## Welke schepen?

Schepen die `UK` met een nummer uitzenden, komen vanzelf in beeld. Andere schepen, bijvoorbeeld onder een andere vlag, voeg je toe in `vloot.json` in het volume `gegevens`:

```json
{ "schepen": [{ "mmsi": 211000001, "nr": "UK 900", "naam": "Voorbeeld" }], "verberg": [244000009] }
```

Wil een schipper niet op de kaart, zet zijn MMSI dan bij `verberg`. De app leest het bestand binnen tien seconden opnieuw.

Ver uit de kust toont de app standaard een plek bij benadering, zodat visgronden geheim blijven (`VISPLEK=vaag`). Dat gebeurt op de server.

## Ontwikkelen

`npm ci && npm test && npm start`. Open `public/index.html` rechtstreeks voor een voorbeeldweek zonder server.

Kustlijn: GSHHG (LGPL), uitgedund. Letters: Sofia Sans (SIL OFL).

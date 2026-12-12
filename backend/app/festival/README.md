# festival (Onete)

Ziua festivalului: aglomerația simulată, avertizările, autobuzul și cazarea verificată. Contract: `docs/API_CONTRACT.md`, „Ziua festivalului”.

- **Zonele:** `data/zones.json`. `capacity` e limita de siguranță, `usual` cât de plină e zona într-o zi normală. `planet` e festivalul de care ține, `lat`, `lng` și `radius_m` spun ce GPS cade în zonă, iar `x`, `y` și `size` unde stă pe desen (în procente). `slug` e unic pe toate planetele, iar zonele aceleiași planete nu se suprapun.
- **`GET /zones?planet=`** (`list_zones`): zonele unei planete, cu `level` de acum. Fără `planet`: `valuri`.
- **Simulatorul** (`store.py`) înlocuiește senzorii. Timpul merge de 15 ori mai repede (`SPEED`), deci 30 de minute trec în 2.
- **Estimarea** prelungește tendința ultimelor 5 minute. Nu știe ce scenariu rulează, deci ar merge la fel cu senzori reali.
- **Autobuzul:** cursele sunt produse cu `kind: "transport"` în `data/bookables.json` (`route`, `times`, 50 de locuri pe cursă). Se vând prin coș, ca mesele.
- **Cazarea verificată:** `data/lodging.json`. Gazdele sunt fictive și nu se rezervă prin aplicație.
- **Pentru asistent:** `live_status()` (ce vede un vizitator) și `list_trips(day=None, from_=None)`.

**În demo:** la `/organizator`, apasă „Se umple fața scenei”. Avertizarea apare după 40–55 de secunde, iar zona devine periculoasă după vreo 2 minute și jumătate. „Înapoi la normal” șterge tot.

Rutele `/organizer/*` cer rolul `organizer`. Avertizările critice ajung și ca notificare la toți organizatorii, o dată pe scenariu.

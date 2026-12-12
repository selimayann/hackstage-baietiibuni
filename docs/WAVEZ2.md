# WAVEZ 2: găsește-ți oamenii, Zirka și planetele

Hotărât de Ayan pe 12 dec, seara. Se adaugă peste `docs/WAVEZ.md`, nu îl înlocuiește. Task-ul fiecăruia e în `docs/team/<x>.md`, secțiunea „WAVEZ 2”. Contractul e în `docs/API_CONTRACT.md`, partea „WAVEZ 2”.

## Ce construim

1. **Găsește-ți oamenii.** Prietenii (grupuri cu cod) și familia se văd pe harta pe zone.
   - Cu internet: locul din GPS.
   - Fără internet: telefonul emite prin Bluetooth un cod anonim. Un telefon cu WAVEZ din apropiere, care are internet, îl aude și trimite locul la server. Același lucru îl poate face o placă ESP32 a lui Petru sau poarta.
   - Dacă nimeni din jur nu are internet, telefoanele se văd direct: „Andrei e aproape”.
2. **Zirka, asistentul cu voce.** Vorbești cu el și îți răspunde cu voce. Te duce prin aplicație, îți spune unde ți-e prietenul și poate da o reducere, în limitele puse de organizator.
3. **Interfața „HUD”.** Ecran întunecat, o sferă care pulsează când Zirka ascultă sau vorbește, harta ca un radar. Desen propriu, în culorile WAVEZ: fără nume, sunete sau elemente din filme.
4. **Planetele.** WAVEZ nu e doar pentru un festival. Fiecare festival sau concert mare e o planetă: are orașul, datele, programul, harta și zonele ei. Alegi planeta și toată aplicația se mută pe ea.
5. **Aplicația de Android.** Aceeași aplicație, împachetată, cu locație în fundal și Bluetooth. Pe iPhone rămâne varianta din browser.

## Ordinea (ca să avem ce arăta în orice moment)

| Pas | Ce | Cine |
|---|---|---|
| 1 | Serverul de locație, grupurile, zonele | Ayan, Onete |
| 2 | Harta-radar și grupurile în pagină | Robert |
| 3 | Zirka în scris: găsește prietenul, navigare, reduceri | Petru, Ayan, Alex |
| 4 | Vocea și ecranul lui Zirka | Petru, Robert |
| 5 | Planetele | Ayan (date), Robert (pagini) |
| 6 | Aplicația de Android, apoi Bluetooth între telefoane | Ayan |
| 7 | „Hei, Zirka” ca ascultare continuă | Petru |

Pașii 6 și 7 sunt cei mai riscanți. Plasa de siguranță pentru demo e brățara cu placa lui Petru, care folosește același server.

## Reguli

- **Locația e a omului.** Împărțirea e oprită la început și o pornește fiecare. Păstrăm doar ultimul loc, fără istoric, și îl ascundem după 24 de ore. Organizatorul nu vede pe nimeni.
- **Minorii.** Copilul vede cine îl vede. Părintele e anunțat când copilul oprește împărțirea sau intră într-un grup. Regula veche din `WAVEZ.md` („părintele nu vede locația”) se schimbă în: părintele vede locul doar dacă și copilul a pornit împărțirea.
- **Codul Bluetooth e anonim** și se schimbă zilnic. Cine îl aude nu află al cui e.
- **Reducerile le hotărăște serverul, nu Zirka.** Organizatorul pune procentul maxim, câte se dau în total și cât sunt valabile. Cel mult una pe cont. Zirka doar cere.
- **Zirka are nevoie de internet.** Fără el răspunde doar la lucruri fixe, ca până acum.
- **Banii rămân simulați.** Datele live rămân simulate și scriem asta în pagină.

## Fișiere noi și ale cui sunt

| Cine | Fișiere |
|---|---|
| **Ayan** | `backend/app/core/{location,discounts,planets}.py`, `backend/app/routers/{location,discounts}.py`, `frontend/src/api/location.ts`, `mobile/**` (aplicația de Android) |
| **Robert** | `frontend/src/pages/friends/**` (`/prieteni`), `frontend/src/pages/assistant/**` (`/zirka`), `frontend/src/pages/planets/**` (`/planete`), `frontend/src/components/hud/**` |
| **Petru** | `backend/app/assistant/**`, `frontend/src/components/assistant/**` (și vocea), `hardware/**` |
| **Onete** | `backend/app/data/zones.json`, `backend/app/festival/**`, `frontend/src/components/places/**` |
| **Alex** | `frontend/src/pages/wallet/{Discounts,OrganizerDiscounts}.tsx` (`/reduceri`, `/organizator/reduceri`), coșul |
| **Denis** | `Layout.tsx`, `frontend/src/pages/general/Privacy.tsx` (`/confidentialitate`), `frontend/src/pages/family/**`, `docs/PITCH.md` |

# festival (Onete)

Ziua festivalului: aglomerația simulată, avertizările, autobuzul și cazarea verificată. Contract: `docs/API_CONTRACT.md`, „Ziua festivalului”.

- **Zonele:** `data/zones.json`. `capacity` e limita de siguranță, `usual` cât de plină e zona într-o zi normală. `planet` e festivalul de care ține, `lat`, `lng` și `radius_m` spun ce GPS cade în zonă, iar `x`, `y` și `size` unde stă pe desen (în procente). `slug` e unic pe toate planetele, iar zonele aceleiași planete nu se suprapun.
- **`GET /zones?planet=`** (`list_zones`): zonele unei planete, cu `level` de acum. Fără `planet`: `valuri`.
- **Simulatorul** (`store.py`) înlocuiește senzorii. Timpul merge de 15 ori mai repede (`SPEED`), deci 30 de minute trec în 2.
- **Estimarea** prelungește tendința ultimelor 5 minute. Nu știe ce scenariu rulează, deci ar merge la fel cu senzori reali.
- **Porțile** (`gates.py`, `data/gates.json`, #210): cât se așteaptă acum și peste 15 minute. Estimarea ține cont de tendința cozii, de autobuzele care ajung curând și de câți mai au de intrat. Coada e simulată; biletele pentru azi, scanările din `gate_events` și locurile rezervate la autobuz sunt reale și se adună la ea. `aliases` leagă numele trimis de placă („Poarta 1”) de poarta de pe hartă.
- **Avertizarea pentru o poartă** e un `SafetyAlert` cu `kind: "crowd"` și `zone_slug` = slug-ul porții (și locul de pe hartă). Apare și în `/live`, scrisă pentru vizitatori, cu poarta liberă.
- **Oferta anti-aglomerație:** când o zonă devine aglomerată în cel mult 15 minute, pornește o ofertă de 15 minute spre cea mai liberă zonă cu mâncare din apropiere. Procentul e cel mult 20% și nu trece de limita pusă de organizator la reduceri; cu reducerile oprite nu pornește nimic. Cel mult 3 pe scenariu. Cât merge, zona crește mai încet în simulare. Se vede doar la organizator până există reducerea care se poate folosi.
- **Standurile** (`stands.py`, `data/products.json`, `GET /stands`): ce se vinde la fiecare stand și cât stai la coadă acum. Coada nu vine din câți oameni sunt în zonă, pentru că cine doar trece nu comandă. Vine din sursa standului, `queue` din `products.json`:
  - **comenzi** (implicit): comenzile în așteptare împărțite la câte se predau pe minut în ultimele 10 minute;
  - **plăți cu brățara** (`payments`): cât de ocupată e casa, deci un nivel probabil, fără minute;
  - **nimic** (`none`) sau **a cerut să n-o arătăm** (`refused`): „coadă necunoscută”. Standul rămâne pe hartă și în listă.
  - Comenzile și plățile sunt simulate. `recommend(product, near, minor, stand)` e pentru asistent și ordonează după drum + coada de la sosire, aceeași formulă pentru toți. Cine cere un stand pe nume rămâne la el. Harta face aceeași socoteală cu drumul exact (`components/places/stands.ts`), la `/harta?produs=shaorma&de=poarta-vest`.
- **Autobuzul:** cursele sunt produse cu `kind: "transport"` în `data/bookables.json` (`route`, `times`, 50 de locuri pe cursă). Se vând prin coș, ca mesele.
- **Cazarea verificată:** `data/lodging.json`. Gazdele sunt fictive și nu se rezervă prin aplicație.
- **Pentru asistent:** `live_status()` (ce vede un vizitator) și `list_trips(day=None, from_=None)`.

**În demo:** la `/organizator`, apasă „Se umple fața scenei”. După vreo 10 secunde apare coada de la Poarta Nord, după 20–40 avertizarea pentru fața scenei, iar după 50 pornește oferta și curba se îndoaie. „Înapoi la normal” șterge tot.

Rutele `/organizer/*` cer rolul `organizer`. Avertizările critice ajung și ca notificare la toți organizatorii, o dată pe scenariu.

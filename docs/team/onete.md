# Onete: hartă, locații, FAQ, regulament, camping, mese, padel

**Partea ta e stațiunea însăși:** unde sunt lucrurile, ce rezervi pe lângă bilet și răspunsurile la întrebări.

**Citește întâi:**
- `docs/RECON.md`, secțiunile 1 (rândul „Hartă”), 3, 4 („Totul în același coș”, „Hartă interactivă”) și 6 (Location, Camping, FAQ, Stand pe hartă, Pachete);
- `docs/API_CONTRACT.md`, secțiunea „Locuri, hartă, FAQ și rezervări”, plus `content/store.py` din interfața internă.

**Fișierele tale:** `backend/app/content/**`, `backend/app/routers/{places,bookings,content}.py`, `backend/app/data/{bookables,places,locations,faq}.json`, `backend/app/data/regulament.md`, `frontend/src/pages/places/**`, `frontend/src/components/places/**`.

## Ce face originalul (din RECON)

**Harta** [LIVE]:
- widget pe OpenStreetMap, cu 182 de standuri;
- căutare și filtre pe 12 categorii: Toalete, Intrări, Medical, Mâncare, Cafea, Shopping, Nightlife, Entertainment, Activități, Beauty, Evenimente, Info & servicii.

**Locațiile** [RSC]: ierarhie (`parent_id`, `children[]`), coordonate, culoare, tag-uri cu iconiță.

**Rezervările** [B] [LIVE]:
- camping cu disponibilitate pe zile (`structures[]`, `availability[{date, qty, price}]`, `bundles[]`);
- mese la Berărie (`AddTablesToCart`; formularul pare să ajungă într-un Google Sheet);
- padel (`AddPadelReservationToCart`).

**FAQ** [RSC]: `question`, `answer`, `category_id`, `category_title`, plus regulamentul în `/legal/*`.

**Cazarea:** e oferită prin partenerul valiza.ro, abia în checkout [B].

## Ce facem noi mai bine

- **O pagină „Cazare și camping”** (`/cazare`) cu disponibilitatea vizibilă înainte de checkout, nu ascunsă în el.
- **Mese și padel pe sloturi clare** (dată și oră), care merg în același coș cu biletul. Ayan verifică conflictele de program.
- **Harta legată de evenimente:** din pin ajungi la evenimentele locației, iar asistentul lui Petru poate cere „arată-mi pe hartă”.
- **FAQ cu căutare,** pe categorii.

## Task urgent de la Ayan (13 dec): „Conectează TikTok” să meargă de-adevăratelea

**Are prioritate față de tot ce e mai jos.** Issue-ul cu același conținut e pe GitHub, atribuit ție.

**De ce:** pe `/clipuri-virale`, fanul își leagă contul de TikTok, iar serverul găsește singur clipurile lui cu `#wavez` și le dă puncte după views (de la 20.000 de views, 100 de puncte la 100.000). Codul e gata și testat, dar pe site-ul public lipsesc cheile aplicației TikTok. Pagina scrie deci „Conectarea cu TikTok nu e pornită încă pe server” în loc de buton. E una dintre funcțiile pe care le arătăm în pitch și în video, deci vrem să meargă live la demo.

**Ce există deja (nu rescrie nimic din asta):**
- `backend/app/core/tiktok.py`: OAuth 2.0 cu Login Kit și Display API, scope-urile `user.info.basic,video.list`. Tokenurile stau doar pe server, iar un cont TikTok se leagă de un singur cont WAVEZ.
- Rutele, în `backend/app/routers/loyalty.py`:
  - `GET /api/social/tiktok/connect` dă linkul de acord;
  - `GET /api/social/tiktok/callback` primește răspunsul de la TikTok și te întoarce pe `/clipuri-virale?tiktok=conectat|refuzat|eroare`;
  - `POST /api/social/tiktok/sync` caută clipuri noi;
  - `DELETE /api/social/tiktok` deconectează contul.
- `frontend/src/pages/general/ViralClips.tsx`: cardul cu „Conectează TikTok”, contul conectat, „Caută clipuri noi” și „Deconectează”.
- Variabilele de mediu, descrise în `backend/.env.example`: `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_REDIRECT_URI` și, opțional, `TIKTOK_SCOPES`.

**Ce ai de făcut, în ordine:**
1. **Aplicația TikTok:** pe https://developers.tiktok.com, cu un cont de TikTok făcut pentru demo (nu contul personal), creezi aplicația „WAVEZ” cu:
   - produsele **Login Kit** și **Display API**;
   - scope-urile `user.info.basic` și `video.list` (și `user.info.profile`, dacă îl acordă, ca să vedem și @numele);
   - platforma **Web**, cu adresa `https://valuri.onrender.com`;
   - Redirect URI exact `https://valuri.onrender.com/api/social/tiktok/callback`, plus `http://localhost:8000/api/social/tiktok/callback` pentru test local;
   - Terms of Service `https://valuri.onrender.com/intrebari-frecvente` (pagina ta cu regulamentul) și Privacy Policy `https://valuri.onrender.com/confidentialitate`;
   - iconița din `frontend/public/` și o descriere scurtă, scrisă de noi.
2. **Sandbox:** nu trimitem aplicația la review, pentru că durează zile. În modul **Sandbox** adaugi ca **Target users / testeri** conturile de TikTok cu care facem demo-ul: al tău, al lui Ayan și al cui prezintă. Doar conturile astea se pot conecta, deci notează-le.
3. **Cheile:** `Client key` și `Client secret` i le dai lui Ayan **pe privat** (Discord / WhatsApp), iar el le pune în pagina Render. **Nu le scrie în repo, în commit-uri, în issue-uri sau în PR.** Local le pui doar în `backend/.env`, care e în `.gitignore`.
4. **Test local:** în `backend/.env` pui cele trei variabile, cu redirect-ul pe `localhost:8000`. Pornești `uvicorn` pe portul 8000 și `npm run dev`, intri cu `ioana@wavez.demo` pe `/clipuri-virale`, apeși „Conectează TikTok” și dai acordul cu un cont de tester. Trebuie să te întoarcă pe pagină cu toast-ul „TikTok conectat”.
5. **Test cap-coadă:** de pe contul de tester postezi un clip scurt cu `#wavez` în descriere, apeși „Caută clipuri noi” și verifici că apare în listă cu views-urile și cu sursa „găsit în contul tău”. Încearcă și „Deconectează”, apoi conectează din nou.
6. **Test pe productie:** după ce Ayan pune cheile pe Render și se termină deploy-ul, refaci pașii 4–5 pe https://valuri.onrender.com.
7. **Ghidul pentru demo:** scrii în `docs/team/onete.md`, sub task-ul ăsta, ce conturi sunt testeri, ce clip de test e postat și pașii exacți pentru prezentare (maximum 6 rânduri). Fără chei și fără parole.

**Dacă ceva nu merge în cod:** `tiktok.py`, `loyalty.py` și `ViralClips.tsx` nu sunt fișierele tale. Nu le modifica. Deschide un issue atribuit lui Ayan (`selimayann`), în care pui:
- ce ai apăsat;
- ce a răspuns serverul, din DevTools → Network;
- linia din logul `uvicorn`, fără tokenuri.

Erorile pe care le vei vedea cel mai des:
- `redirect_uri` diferit de cel din aplicația TikTok, chiar și cu un `/` în plus la final;
- un cont care nu e adăugat ca tester;
- un scope care nu e aprobat în aplicație.

**Gata înseamnă:**
- pe https://valuri.onrender.com/clipuri-virale apare butonul;
- un cont de tester se conectează;
- clipul cu `#wavez` apare singur după „Caută clipuri noi”;
- ghidul de demo e scris;
- ai un rând nou în secțiunea ta din `AI_USAGE.md`, dacă ai folosit AI.

## WAVEZ 2: task-ul tău nou (12 dec, seara)

**Are prioritate față de tot ce e mai jos, în afară de issue-urile deschise pe numele tău.** Citește întâi `docs/WAVEZ2.md` (ce construim, ordinea, regulile), apoi partea „WAVEZ 2” din `docs/API_CONTRACT.md`. Tipurile și funcțiile din `types.ts` și `client.ts` sunt deja scrise, iar rutele din `App.tsx` sunt înregistrate.

**Tu faci zonele: datele lor și harta pe zone, pentru fiecare planetă.**

**Fișierele tale:** `backend/app/data/zones.json`, `backend/app/festival/**`, `backend/app/routers/festival.py`, `frontend/src/components/places/**`, `frontend/src/pages/places/**`.

1. **Zonele ca date.** În `zones.json`, fiecare zonă primește `radius_m` (raza în metri în jurul centrului) și forma de pe desen (`x`, `y` sau un contur), plus `planet` (slug-ul planetei; cele de acum sunt ale planetei `valuri`). Serverul de locație citește `lat`, `lng` și `radius_m` de aici ca să afle zona din GPS, deci păstrează numele câmpurilor.
2. **`GET /zones?planet=`** (public): `Zone[]`, cu aglomerația curentă din `/live` (`level`), ca harta-radar a lui Robert și Zirka să spună „e aglomerat acolo”.
3. **Harta pe zone:** o componentă reutilizabilă, de exemplu `<ZoneMap zones people meetingPoint onPickZone />`, pe care o folosește și Robert în `/prieteni`. Zona se poate apăsa (pentru „Sunt aici”).
4. **Drumul până la un om:** ruta ta de la #104 primește ca destinație și zona unui prieten („du-mă la Andrei”).
5. **Planete noi:** când Ayan adaugă o planetă, îi faci zonele și harta (măcar 3–4 zone).

**Ordinea:** 1 și 2 întâi (Robert și Ayan depind de ele), apoi 3.

**Cum verifici:** `GET /api/zones` întoarce cele 6 zone cu `radius_m`; un punct GPS din mijlocul unei zone e pus în ea de `POST /api/me/location`.

## WAVEZ: task-urile tale noi (12 dec)

**Astea au prioritate față de tot ce e mai jos în fișier.** Aplicația devine WAVEZ, locul în care artiștii se întâlnesc cu fanii lor.

**Citește întâi:**
- `docs/WAVEZ.md`: povestea, rolurile, cine ce face și drumul de demo;
- `docs/API_CONTRACT.md`, partea „WAVEZ”: „Ziua festivalului”;
- `frontend/src/api/types.ts` și `client.ts`, partea „WAVEZ”: tipurile și funcțiile sunt deja scrise.

**Reguli:** fă P1 cap-coadă înainte de P2. Banii sunt simulați, numele sunt fictive, iar paginile arată o stare goală cât timp un backend nu e gata (rutele răspund 404).

**Gata de la Ayan (12 dec):** tot nucleul P1 e pe `main`, deci poți renunța la datele de probă.
- **`auth.require_role("organizer")`** există: pune-l pe `/organizer/live` și `/organizer/simulate`.
- **`notifications.notify_role("organizer", "safety", titlu, text, link="/organizator")`** trimite avertizarea tuturor organizatorilor.
- **`GET /organizer/gate`** (`getGateOverview()`) răspunde real, pentru cardul „La porți”: câți sunt înăuntru și trecerile fără scanare, cu numele mascate.
- **`docstore`** e activ, dacă vrei să păstrezi ceva între reporniri.
- **Conturi demo pentru testat** (cu `docker compose up --build`, parola `demo12345`): `ioana@wavez.demo` (fan), `mama@wavez.demo` și `andrei@wavez.demo` (părinte și copil de 15 ani, deja legați), `lena@wavez.demo` (limba germană), `artist@wavez.demo` (artistul `luna-valcu`), `organizator@wavez.demo`. Pe site-ul public parola e alta: cere-o lui Ayan.

**Partea ta: ziua festivalului.** Faci și backend-ul, și paginile.

**Fișierele tale noi:** `backend/app/festival/**`, `backend/app/routers/festival.py` (deja înregistrat), `backend/app/data/{transport,lodging,zones}.json`, `frontend/src/pages/festival/**`, `frontend/src/components/festival/**`. Rămân ale tale și `content/**` și `pages/places/**`.

**P1: intră în demo**
1. **Zonele și simularea** (`backend/app/festival/`): 5–6 zone cu capacitate (din `zones.json`) și un simulator care schimbă numărul de oameni în timp. `GET /live` pentru vizitatori, `GET /organizer/live` cu estimarea pe 30 de minute.
2. **Scenariile de demo:** `POST /organizer/simulate` cu `normal`, `surge` (zona din fața scenei se umple în câteva minute) și `heat` (caniculă). Trebuie să poată fi pornite din pagină, în timpul prezentării.
3. **Avertizarea cu 30 de minute înainte:** când estimarea unei zone ajunge la `danger`, sau când căldura și aglomerația trec împreună de prag, apare un `SafetyAlert`. Cele `critical` ajung și ca notificare la organizatori: `notifications.notify_role("organizer", "safety", ...)`.
4. **Harta live pentru vizitatori** (`MapPage.tsx`): un comutator „Aglomerație” care colorează zonele după `level`, cu legendă în cuvinte, nu doar culori. Scrie vizibil „date simulate”.
5. **Apă și prim ajutor:** adaugă în `places.json` punctele de apă și de prim ajutor și pune pe hartă două butoane mari: „Unde e apă” și „Prim ajutor”.
6. **Tabloul organizatorului** (`/organizator`, `Organizer.tsx`, doar rol `organizer`): zonele cu numărul de oameni și tendința, avertizările sus, temperatura, butoanele de scenariu. Adaugă și un card „La porți” din `getGateOverview()`: câți sunt înăuntru și trecerile fără scanare.

**P2: întregește promisiunea**
7. **Autobuzul** (`/transport`, `Transport.tsx`): curse din Constanța și Mangalia, dus și întors, cu locuri rămase. Locul se cumpără prin coș, ca la camping: `GET /transport/trips` întoarce `product` și `selection`, iar capacitatea pe cursă o verifici în `check_availability`. Produsele au `kind: 'transport'`.
8. **Cazare verificată** (`GET /lodging` și o secțiune în `Stay.tsx`): 5–6 cazări fictive, cu insigna „Verificată” și lista a ce s-a verificat.
9. **Funcțiile pentru Petru** din `app/festival/store.py`: `live_status()` și `list_trips()`, ca asistentul să răspundă la „unde e aglomerat?” și „când pleacă autobuzul?”.

**P3**
10. Ruta pe hartă până la cel mai apropiat punct de apă sau de prim ajutor.

**Depinzi de:** Ayan (`require_role`, `notify_role`, `docstore`). Simularea poate sta în memorie. Până apare `require_role`, lasă ruta deschisă și pune verificarea la sfârșit.

## Schimbări din core care te privesc (de la Ayan, 12 dec)

Citește-le înainte de task-uri.

**Ai de făcut: issue #44** (`gh issue view 44`)
- `BookableSlot` are câmpul opțional `product?: Product` în `types.ts` și în contract (cererea ta din #16).
- Completează-l în `content/store.py` (`slot_availability`) și arată în `SlotBooking.tsx` numele și defalcarea prețului, ca la camping.

**De știut, fără nimic de schimbat**
- **Stocul pe sloturi și pe nopți** îl verifică core-ul la adăugarea în coș și la checkout, prin `content.store.check_availability` (PR #13). Stocul global al produselor tale nu mai scade la checkout.
- **Date care se schimbă:** dacă ai nevoie să păstrezi ceva între reporniri, nu-ți face fișiere proprii. Deschide un issue pentru Ayan, pentru un tabel în `app/core/db.py`.
- **Site-ul public:** https://valuri.onrender.com. Fiecare merge pe `main` se publică singur în câteva minute, deci `main` trebuie să meargă mereu.
- **Baza de date:** conturile, coșurile, comenzile, biletele și stocul stau în PostgreSQL (în Docker) sau SQLite (local, fără configurare). După pull: `pip install -r requirements.txt` în `backend/`, sau `docker compose up --build`.
- **Locațiile au nume noi** (Art. 9.1): Scena Dunelor (`scena-dunelor`), Faleza Valurilor (`faleza-valurilor`), Curtea cu Nuci (`curtea-cu-nuci`). Scena Plajei rămâne. Trei evenimente au slug nou: `luna-valcu-faleza-10-iul`, `seara-de-jazz-curte-12-iul`, `balkan-night-curte-19-iul`.

## Task-uri, în ordine

1. **Datele fictive** (`backend/app/data/`):
   - `locations.json`: 4–6 locații inventate, aceleași slug-uri ca în `events.json` (te înțelegi cu Ayan);
   - `places.json`: ~40 de pini pe categorii, pe o zonă de litoral fictivă (coordonate aproximative, nume inventate);
   - `faq.json`: ~20 de întrebări în 4–5 categorii;
   - `regulament.md`: regulament fictiv, scurt, cu reguli de vârstă, obiecte interzise și acces;
   - `bookables.json`: produsele de camping (cort, glamping), mese și padel, ca `Product` cu `sku` și `fees`.
2. **`content/store.py`:** toate funcțiile din contract. **Prioritar, cu termen: prima oră.** Petru depinde de ele.
3. **Routerele:**
   - `places.py`: `/api/places`, `/api/locations`, `/api/locations/{slug}`;
   - `content.py`: `/api/faq`, `/api/regulament`;
   - `bookings.py`: disponibilitatea pentru camping, mese și padel. Stocul scade prin checkout-ul lui Ayan.
4. **`MapPage.tsx`** (`/harta`):
   - hartă Leaflet sau MapLibre cu tile-uri OSM (atribuire obligatorie);
   - pini colorați pe categorii, filtre ca butoane, căutare și listă laterală sincronizată cu harta;
   - suport pentru `?place=<slug>`, ca să deschidă un pin (folosit de asistent).
   - Leaflet se instalează în `frontend/package.json`. Anunță echipa când adaugi o dependență.
5. **`LocationPage.tsx`:** locația cu descrierea, sub-locațiile și evenimentele ei, plus mini-hartă.
6. **`Stay.tsx`** (`/cazare`):
   - camping: interval și număr de persoane, opțiunile cu preț pe noapte și total cu comisioane, „Adaugă în coș” (`useCart().addItem` cu `selection`);
   - mese și padel: dată, apoi sloturile disponibile, apoi „Rezervă”.
7. **`Faq.tsx`:** FAQ pe categorii, cu căutare, acordeon accesibil și link spre regulament.

## Dependențe

- **Ayan:** coșul trebuie să cunoască SKU-urile din `bookables.json` (le încarcă store-ul lui).
- **Denis:** componentele UI.

## Pentru demo

Arată harta cu filtre și căutare, apoi camping și o masă puse în același coș cu biletul.

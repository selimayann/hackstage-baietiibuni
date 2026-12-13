# Robert: descoperire (acasă, evenimente, calendar, eveniment, artist, căutare)

**Partea ta e ce vede omul primul:** cum găsește un eveniment și cum alege biletul.

**Citește întâi:**
- `docs/RECON.md`, secțiunile 3, 4 („Bilete”), 5 (pașii 1–3) și 6 (Event, Product, Artist, Happening);
- `docs/API_CONTRACT.md`, secțiunea Catalog;
- `frontend/src/api/types.ts`.

**Fișierele tale:** `frontend/src/pages/discovery/**`, `frontend/src/components/discovery/**`.

Folosești:
- `getEvents`, `getEvent`, `getArtist` și `search` din `src/api/client.ts`;
- `useCart().addItem(...)` din `src/state/CartContext.tsx`.

## De la Ayan (13 dec): conturile de șofer și schița autobuzului. Testează și modifică

**Are prioritate:** Ayan așteaptă acordul tău pe PR-ul #307 înainte de merge. Codul e pe `feat/ayan`, nu pe `main`.

**Ce a făcut Ayan, lângă autobuzele tale** (nu ți-a schimbat niciun fișier):
- **`/organizator/soferi`:** organizatorul adaugă, modifică, dezactivează și șterge conturi de șofer. Contul primește rolul `driver`, cel cerut de „Modul șofer”.
- **Intrarea șoferului:** un link de o singură folosire, arătat ca QR (`/sofer?cod=…`), fără parolă. Ține 72 de ore.
- **`/sofer`:** șoferul își setează câte scaune și câte locuri în picioare are autobuzul. Vede schița cu scaunele numerotate, cine stă pe fiecare (așteptat sau urcat), cei în picioare și treptele de ocupare. De acolo are buton spre „Modul șofer”.
- **Fișierele:** `backend/app/core/staff.py`, rutele de la sfârșitul `backend/app/routers/auth.py`, `frontend/src/api/staff.ts`, `frontend/src/pages/account/{OrganizerDrivers,DriverHome}.tsx`, `frontend/src/components/account/BusSeatMap.tsx`. Contractul e în `docs/API_CONTRACT.md`, „Conturile de șofer de autobuz și schița autobuzului”.

**Ce citește din codul tău** (dacă redenumești ceva, schița se strică):
- `live.driving(user)`, `bookings.run(run_id)` și `schedule.data()["bus"]`;
- colecția `bus.bookings`, câmpurile `run_id`, `kind`, `bus`, `seat`, `status`, `used_by`, `used_run`, `first_name`, `stop_name`;
- biletele nerezervate le numără pe cele scanate de șoferul respectiv pe cursa lui (`used_by` + `used_run`).

**Cum testezi:**
1. `git fetch && git checkout feat/robert && git merge origin/feat/ayan`, apoi pornești backend-ul și frontend-ul.
2. Intri ca `organizator@wavez.demo`, mergi la „Contul meu” → „Conturile de șoferi” și adaugi un șofer.
3. Deschizi linkul de intrare într-o fereastră privată: ajungi pe `/sofer`, ca șofer.
4. Setezi numărul de scaune, apoi pornești o cursă din „Modul șofer”.
5. Dintr-un cont de fan rezervi un loc numerotat și unul nerezervat pe cursa aceea, le scanezi ca șofer și te uiți pe schiță.

**Ce are Ayan nevoie de la tine:**
- **Răspunsul pe PR-ul #307**, la cele trei întrebări de acolo: câmpurile citite, dacă vânzarea ține cont de autobuzul șoferului (`staff.bus_settings(user)` îți dă `{seats, standing, numbered, custom}`) și dacă vrei schița arătată după scanare.
- **Modificările pe care le crezi necesare.** În fișierele tale le faci direct. Pentru partea asta de autobuz, Ayan e de acord să modifici și în fișierele lui de mai sus: scrie în PR ce ai schimbat și de ce.
- **Două idei care ar fi în fișierele tale:** locul arătat pe schiță imediat după scanare (componenta `BusSeatMap` se poate importa) și scanarea blocată cât autobuzul e în mers.

## Ce face originalul (din RECON)

**Descoperire** [P]:
- homepage-ul;
- `/calendar`, pe săptămâni, cu butoanele „Ia bilet”, „Află mai multe” și „Rezervă masă”;
- `/events`, cu serii de evenimente.

**Pagina evenimentului** [LIVE]: dată, oră, locație, reguli pentru minori, artiști, distribuire, butonul „de la X RON”.

**Selectorul de bilete** [LIVE]:
- se deschide la `?ticketSelection=true`, cu tab-urile „Bilete de o zi” și „Camping”;
- fiecare categorie are zone, beneficii și cantitate aleasă cu `−`/`+`;
- urmează „Cumpără”, apoi „Continuă la checkout”;
- prețul include comisionul de emitere, iar restul comisioanelor apar abia în coș [B].

**Valuri de vânzare:** prețul curent și prețul următorului val, cu data de start [RSC].

## Ce facem noi mai bine (RECON §9)

- **Comisioanele, defalcate pe fiecare categorie de bilet:** „120 RON bilet + 6 RON emitere + 3 RON platformă = 129 RON”, adică `base_price`, `fees` și `price_total`. Fără surprize în coș.
- **Valul următor, vizibil:** „Prețul crește la 149 RON în 3 zile”, ca să încurajeze cumpărarea.
- **Filtre clare** în calendar și în listă (zi, locație, gen sau tag) și căutare rapidă.

## WAVEZ 2: task-ul tău nou (12 dec, seara)

**Are prioritate față de tot ce e mai jos, în afară de issue-urile deschise pe numele tău.** Citește întâi `docs/WAVEZ2.md` (ce construim, ordinea, regulile), apoi partea „WAVEZ 2” din `docs/API_CONTRACT.md`. Tipurile și funcțiile din `types.ts` și `client.ts` sunt deja scrise, iar rutele din `App.tsx` sunt înregistrate.

**Tu faci toată interfața nouă: harta-radar, ecranul lui Zirka și planetele.** Stilul e „HUD”: întunecat, cu inele, cifre live și o sferă care pulsează. Desen propriu, în culorile WAVEZ, fără nimic luat din filme.

**Fișierele tale:** `frontend/src/pages/{friends,assistant,planets}/**`, `frontend/src/components/hud/**`.

1. **`/prieteni`, harta-radar.**
   - Oamenii vin din `getPeople()`, grupurile din `getGroups()`, zonele din `getZones()`.
   - Fiecare om e un punct în zona lui, cu „văzut acum 2 min” și sursa (`gps`, `relay`, `beacon`, `gate`). Fără loc cunoscut: apare în listă, nu pe hartă.
   - Se vede clar diferența dintre „live” și „ultimul loc cunoscut”.
   - Punctul de întâlnire al grupului e pe hartă și rămâne vizibil fără semnal (ține-l în `localStorage`).
   - Pornirea locației: comutatorul „Împarte locația mea” cheamă `startLocationSharing()` din `src/api/location.ts`, care face restul (GPS, rezerva fără semnal).
   - Fără GPS sau în demo: omul apasă o zonă și alege „Sunt aici” (`sendLocation({ zone })`).
2. **Grupurile:** creezi (`createGroup`), intri cu cod (`joinGroup`), ieși (`leaveGroup`), pui punctul de întâlnire (`setMeetingPoint`).
3. **`/zirka`, ecranul asistentului.** Sfera cu stările „ascultă”, „gândește”, „vorbește”; textul rostit apare și scris; buton mare de microfon. Vocea și conversația le dă Petru printr-un hook din `components/assistant` (cere-i-l prin issue dacă nu există încă). Tu faci doar ecranul.
4. **Cardul de reducere:** când răspunsul lui Zirka are acțiunea `discount`, arată codul, procentul și până când e valabil, cu butonul „Pune-o în coș”.
5. **`/planete`, planetele.** `getPlanets()` întoarce festivalurile și concertele mari, fiecare o planetă cu oraș, date și culoare.
   - Ecranul de alegere: planetele ca un sistem, cea live în față. Alegerea se ține minte (`localStorage`) și se vede în antet (cere-i lui Denis locul din `Layout.tsx` prin issue).
   - Pagina planetei: programul, harta ei și intrarea în „Găsește-ți oamenii”.
   - Acasă: planeta aleasă hotărăște ce evenimente apar primele.
6. **Mișcarea:** fiecare animație are variantă statică pentru `prefers-reduced-motion`, iar textul rămâne lizibil pe fundalul întunecat (WCAG AA).

**Ordinea:** 1 și 2 (intră în demo), apoi 3 și 4, apoi 5. Issue-ul #106 (abonarea vizibilă) rămâne înaintea lor.

**Cum verifici:** două conturi demo în același grup (`ioana`, `lena`); unul pune „Sunt aici” la Scena Plajei, celălalt îl vede acolo în câteva secunde. Oprești rețeaua din DevTools: punctul de întâlnire și ultimele locuri rămân pe ecran.

## WAVEZ: task-urile tale noi (12 dec)

**Astea au prioritate față de tot ce e mai jos în fișier.** Aplicația devine WAVEZ, locul în care artiștii se întâlnesc cu fanii lor.

**Citește întâi:**
- `docs/WAVEZ.md`: povestea, rolurile, cine ce face și drumul de demo;
- `docs/API_CONTRACT.md`, partea „WAVEZ”: „Comunitate”, plus „Puncte, recompense și abonamente”;
- `frontend/src/api/types.ts` și `client.ts`, partea „WAVEZ”: tipurile și funcțiile sunt deja scrise.

**Reguli:** fă P1 cap-coadă înainte de P2. Banii sunt simulați, numele sunt fictive, iar paginile arată o stare goală cât timp un backend nu e gata (rutele răspund 404).

**Gata de la Ayan (12 dec):** tot nucleul P1 e pe `main`, deci poți renunța la datele de probă.
- **Abonamentele** merg: `GET /artists/{slug}/tiers` întoarce nivelurile tale din `community.json`, iar `subscribe` deschide lacătul (issue-ul tău #61 e închis).
- **Punctele:** `points.award` primește și `"demand_vote"`; în istoric apare ca `vote`.
- **`docstore`** e activ, deci urmăririle, like-urile și voturile rămân după repornire.
- **Presale:** evenimentul `luna-valcu-lansare-14-aug` e în presale până pe 20 decembrie. Pagina ta de eveniment arată deja refuzul coșului. Vezi issue-ul pentru banner.
- **De știut:** nivelurile tale de abonament se numesc Val, Maree, Furtună, la fel ca nivelurile de puncte din pagina lui Alex. Dacă vrei să nu se confunde, redenumește-le în `community.json` (de exemplu Fan, Superfan).
- **Conturi demo pentru testat** (cu `docker compose up --build`, parola `demo12345`): `ioana@wavez.demo` (fan), `mama@wavez.demo` și `andrei@wavez.demo` (părinte și copil de 15 ani, deja legați), `lena@wavez.demo` (limba germană), `artist@wavez.demo` (artistul `luna-valcu`), `organizator@wavez.demo`. Pe site-ul public parola e alta: cere-o lui Ayan.

**Partea ta: fanul și artistul lui.** Faci și backend-ul, și paginile.

**Fișierele tale noi:** `backend/app/community/**`, `backend/app/routers/community.py` (deja înregistrat), `backend/app/data/community.json`, `frontend/src/pages/community/**`, `frontend/src/components/community/**`. Rămân ale tale și `pages/discovery/**`.

**P1: intră în demo**
1. **Datele de pornire** (`backend/app/data/community.json`): pentru 3–4 artiști din `events.json`, câte 3–5 postări (o noutate, un sneak peek în premieră pentru abonați, un listening party cu oră de început), 4–6 concerte în alte orașe și voturi de pornire pe orașe. Totul fictiv.
2. **Backend-ul hub-ului:** `GET /artists/{slug}/hub`, urmărire, `GET /feed`, like. Postarea în premieră vine cu `locked: true` și fără conținut pentru cine nu e abonat (`subscriptions.is_subscribed`).
3. **Pagina artistului devine hub** (`ArtistPage.tsx`): buton „Urmărește”, postările, cardul de sneak peek cu lacăt și butonul „Abonează-te ca să-l vezi”, abonarea (`getTiers`, `subscribe`, plată simulată), listening party cu numărătoare inversă.
4. **Feed-ul** (`/comunitate`, `Feed.tsx`): postările artiștilor urmăriți. Fără cont sau fără urmăriri: artiști recomandați.
5. **Calendarul unic:** `GET /tour` și, în `Calendar.tsx`, concertele din alte orașe lângă cele de pe WAVEZ, cu un filtru „Doar artiștii mei”.
6. **„Vreau concert aici”:** `GET` / `POST /artists/{slug}/demand`, plus în hub butonul și harta cu orașele (Leaflet e deja în proiect). Un vot dă puncte: `points.award`.
7. **Funcțiile pentru Petru** din `app/community/store.py`: `followers`, `demand`, `posts` (semnăturile sunt în contract). Studioul artistului le folosește.

**P2: întregește promisiunea**
8. **Comentarii** la postări, trecute prin `ai.moderation.check`. Mesajul oprit se întoarce cu explicația, fără să dispară ce a scris omul.
9. **Clipuri de la show-uri:** omul lipește un link, clipul trece prin moderare și, aprobat, dă puncte. Arată-le în hub.
10. **Postarea artistului:** formularul din care contul de artist publică (`createPost`), cu „în premieră pentru abonați, X ore”.
11. **Acasă** (`Home.tsx`): pentru omul logat, o bandă „De la artiștii tăi”.

**P3**
12. Camera de listening party: numărătoare, apoi „Ascultă acum” cu un player și comentarii live.

**Depinzi de:** Ayan (`is_subscribed`, `points.award`, `docstore`), Petru (`moderation.check`, doar la P2). Până apar, pornește din JSON și ține urmăririle în memorie.

## Schimbări din core care te privesc (de la Ayan, 12 dec)

Citește-le înainte de task-uri. Nu ai nimic de schimbat în paginile tale.

**Autobuze (#276): ce e gata din nucleu (13 dec).** Contractul: `docs/API_CONTRACT.md`, „Autobuze”.
- **Rolul `driver`** și contul `sofer@wavez.demo`: `auth.require_role("driver")` pe server, `isDriver(user)` în pagină. Nu e șoferul verificat din carpooling (acela e o etichetă, nu un rol).
- **Produsele:** pune-le în `backend/app/data/buses.json`, cheia `products`, cu `needs_selection: "bus"` și tabelul `prices` (stație → fel de loc → preț). Un produs pe linie; prețul se calculează din `selection`.
- **Coșul și biletul:** `addItem(sku, 1, {date, time, run, stop, kind, seat})`. Biletul are `run_id` și `seat` și QR-ul viu, ca orice bilet.
- **`app/core/bus.py`:** `price_table`, `occupancy`, `ticket`, `tickets_of`, `board` (scanerul șoferului), `claim_seats`, `set_position`, `positions`.
- **Regulile tale la rezervare:** scrie `check_availability(sku, qty, selection)` în `app/buses/store.py`; coșul o cheamă singur.
- **`routers/buses.py`** e înregistrat și gol: scrie rutele acolo. Limitele pentru `/api/bus/position` și `/api/bus/scan` sunt puse.
- **`carpool.seats_leaving(start, end)`** îți spune câte locuri pleacă din festival cu mașinile.

**Issue-urile tale de securitate sunt rezolvate (PR #41)**
- **#24:** comanda se deschide doar cu tokenul primit la checkout (antetul `X-Order-Token`) sau din contul cumpărătorului. Altfel 404, la fel ca pentru o comandă care nu există.
- **#25:** personalizarea și check-in-ul online le face doar cumpărătorul (403 altfel). Check-in-ul la poartă cere QR-ul semnat și `STAFF_KEY`.
- **#26:** `OTP_DEMO` trebuie pornit explicit. În demo nu se mai preiau comenzi după email; o comandă de vizitator se leagă de cont doar cu tokenul ei.
- **#27:** IP-ul pentru limita de request-uri vine dintr-un singur antet, cel suprascris de proxy (`TRUSTED_IP_HEADER`).
- Fiecare are teste în `backend/tests/test_security.py`. Dacă mai rulezi verificarea de securitate și găsești ceva, deschide un issue pentru Ayan.

**De știut**
- **Căutarea și listele** iau numele locațiilor din API, deci numele noi apar singure.
- **Conturi:** `useAuth()` din `src/state/AuthContext.tsx`, dacă vrei să arăți ceva doar celor logați.
- **Site-ul public:** https://valuri.onrender.com. Fiecare merge pe `main` se publică singur în câteva minute, deci `main` trebuie să meargă mereu.
- **Baza de date:** conturile, coșurile, comenzile, biletele și stocul stau în PostgreSQL (în Docker) sau SQLite (local, fără configurare). După pull: `pip install -r requirements.txt` în `backend/`, sau `docker compose up --build`.
- **Locațiile au nume noi** (Art. 9.1): Scena Dunelor (`scena-dunelor`), Faleza Valurilor (`faleza-valurilor`), Curtea cu Nuci (`curtea-cu-nuci`). Scena Plajei rămâne. Trei evenimente au slug nou: `luna-valcu-faleza-10-iul`, `seara-de-jazz-curte-12-iul`, `balkan-night-curte-19-iul`.

## Task-uri, în ordine

1. **Componente** (`components/discovery/`):
   - `EventCard`;
   - `PriceTag`, care afișează `price_total` și „include comisioane”;
   - `FeeBreakdown`;
   - `TicketTierCard` (zone, beneficii, badge, stoc, sold out, val).
   - Până când Ayan livrează API-ul, folosește date de test locale, dar cu tipurile din `types.ts`.
2. **`Events.tsx`:** listă cu filtre (locație, tag, interval de date) și căutare, cu stări de încărcare, gol și eroare.
3. **`EventDetail.tsx`:**
   - hero, detalii, reguli și vârstă, artiști, program (happenings);
   - **selectorul de bilete**: cantitate cu `−`/`+`, alegerea zilei când `needs_selection === 'day'` și total live cu defalcare;
   - butonul „Adaugă în coș”, care apelează `useCart().addItem` și apoi trimite spre `/cos`.
4. **`Calendar.tsx`:** vizualizare pe săptămâni, cu evenimentele pe zile și butoanele „Ia bilet” și „Detalii”.
5. **`Home.tsx`:** evenimentele recomandate (`is_featured`), următoarele zile, locațiile cu link spre harta lui Onete și invitația către asistent.
6. **`ArtistPage.tsx`:** artistul și evenimentele lui. Adaugă și o bară de căutare (`search`) în componentele tale.
7. **Polish:** responsive pe mobil, accesibilitate (focus, etichete, contrast), componentele UI ale lui Denis când apar.

## Dependențe

- **Ayan:** API-ul de catalog (în prima oră).
- **Denis:** componentele UI. Până atunci folosești Tailwind simplu.
- **Onete:** componenta de alegere a camping-ului, dacă vrei tab-ul „Camping” în eveniment. Până atunci pui un link spre `/cazare`.

## Pentru demo

Arată fluxul de la pagina de acasă la eveniment, alegerea a două bilete cu totalul transparent și adăugarea în coș.

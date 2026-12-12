# Denis: design system, brand fictiv, layout, accesibilitate, performanță, pitch

**Partea ta face ca aplicația să arate a produs unitar** și să câștige criteriul „prezentare”. Tot tu aduni dovezile pentru „impact” și „aplicabilitate”.

**Citește întâi:** `docs/RECON.md`, secțiunile 1 (rândul „Tracking”), 2, 4, 9 și 10.

**Fișierele tale:** `frontend/src/components/layout/**`, `frontend/src/components/ui/**`, `frontend/src/brand.ts`, `frontend/src/index.css`, `frontend/src/pages/general/**`, `frontend/public/**`, `README.md`, `docs/PITCH.md`.

## Ce face originalul (din RECON)

- **Foarte greu:** ~70 de fișiere JS și 8+ servicii de tracking (GTM, GA4, Google Ads, Meta, TikTok, Clarity, Contentsquare, Cookiebot) [LIVE].
- **Mult de navigat** [LIVE] [P]: meniuri expandabile („Bilete”, „Descoperă”, „Promenada”, „Trebuie să știi”), temă light/dark, comutator de limbă, căutare, coș, profil, buton „Cumpără bilet” mereu vizibil.
- **Pagină de accesibilitate** (`/pers-dizabilitati`), dar cu formular extern (Google Forms) blocat chiar de CSP-ul lor [LIVE].

## Ce facem noi mai bine (RECON §9, ultimul rând)

- **Aplicație ușoară:** fără trackere, cât mai puțin JavaScript, încărcare rapidă. Dovedim cu un audit Lighthouse, al nostru comparat cu originalul.
- **Accesibilitate WCAG 2.2 AA** de la început: contrast, focus vizibil, navigare din tastatură, etichete.
- **Un brand fictiv coerent.** Nimic NIBIRU (Art. 9.1).

## WAVEZ 2: task-ul tău nou (12 dec, seara)

**Are prioritate față de tot ce e mai jos, în afară de issue-urile deschise pe numele tău.** Citește întâi `docs/WAVEZ2.md` (ce construim, ordinea, regulile), apoi partea „WAVEZ 2” din `docs/API_CONTRACT.md`. Tipurile și funcțiile din `types.ts` și `client.ts` sunt deja scrise, iar rutele din `App.tsx` sunt înregistrate.

**Tu legi totul în aplicație și spui povestea: meniul, confidențialitatea, familia și pitch-ul.**

**Fișierele tale:** `Layout.tsx`, `frontend/src/pages/general/**`, `frontend/src/pages/family/**`, `frontend/src/components/family/**`, `docs/PITCH.md`.

1. **Meniul:** intrări noi pentru „Prietenii” (`/prieteni`), „Zirka” (`/zirka`), „Reduceri” (`/reduceri`) și „Planete” (`/planete`). Butonul plutitor al asistentului duce la Zirka. Planeta aleasă apare în antet (Robert îți cere locul prin issue).
2. **`/confidentialitate`** (`pages/general/Privacy.tsx`): pe înțelesul omului, ce se întâmplă cu locația: e oprită la început, păstrăm doar ultimul loc, îl ascundem după 24 de ore, organizatorul nu vede pe nimeni, codul Bluetooth e anonim, ce vede părintele. Link din subsol și din comutatorul de locație.
3. **Familia:** pe cardul copilului, ultimul loc (`getPeople()`, cei cu `relation: 'family'`): „lângă Scena Plajei, acum 2 min”, cu link spre `/prieteni`. Dacă copilul nu își împarte locația, spune asta simplu. Copilul vede pe pagina lui cine îl vede.
4. **Primul pas pe telefon:** un ecran scurt care explică de ce cerem locația, Bluetooth-ul și microfonul, înainte de întrebarea sistemului. Fiecare se poate sări.
5. **Notificările** despre locație (copilul a oprit împărțirea, a intrat într-un grup, punct de întâlnire nou) vin cu tipul `family` și duc la `/familie` sau `/prieteni`. Verifică doar că arată bine.
6. **Pitch și demo** (`docs/PITCH.md`): povestea nouă: planetele, „găsește-ți oamenii fără semnal”, Zirka. Pașii de demo, cu cine vorbește și planul B (brățara și placa în locul telefoanelor).

**Cum verifici:** ca `mama`, vezi pe cardul lui Andrei unde a fost văzut ultima dată; ca `andrei`, oprești împărțirea și mama primește notificarea.

## WAVEZ: task-urile tale noi (12 dec)

**Astea au prioritate față de tot ce e mai jos în fișier.** Aplicația devine WAVEZ, locul în care artiștii se întâlnesc cu fanii lor.

**Citește întâi:**
- `docs/WAVEZ.md`: povestea, rolurile, cine ce face și drumul de demo;
- `docs/API_CONTRACT.md`, partea „WAVEZ”: „Familie, brățară, poartă și notificări”, plus „Roluri și profil”;
- `frontend/src/api/types.ts` și `client.ts`, partea „WAVEZ”: tipurile și funcțiile sunt deja scrise.

**Reguli:** fă P1 cap-coadă înainte de P2. Banii sunt simulați, numele sunt fictive, iar paginile arată o stare goală cât timp un backend nu e gata (rutele răspund 404).

**Gata de la Ayan (12 dec):** tot nucleul P1 e pe `main`, deci poți renunța la datele de probă.
- **Notificările** (`getNotifications`, `markNotificationsRead`) răspund real. `kind` e unul dintre: `gate`, `family`, `community`, `wallet`, `presale`, `resale`, `points`, `safety`, `system`.
- **Familia** (`getFamily`, `createFamilyInvite`, `joinFamily`, `removeFamilyMember`, `getChildGateEvents`) răspunde real. Cardul copilului are `inside`, `last_event` și `wallet_balance`.
- **`user.role` și `user.is_minor`** vin din `useAuth()`, pentru meniul pe roluri și reclamele filtrate.
- **`assignTicket(code, childId)`** răspunde real, deci dialogul tău „Dă un bilet” merge. Cu `null` părintele ia biletul înapoi. Biletul are acum `assigned_to`. Contul demo `mama` are două bilete de dat.
- **Notificări în timp real:** `watchNotifications(onNew, onDown)` din `client.ts`. Vezi issue-ul pentru clopoțel.
- **Ca să vezi notificarea de la poartă:** intră ca `mama@wavez.demo`, apoi deschide `/poarta` în altă filă, scrie cheia `poarta-local` și apasă „A intrat” pentru Andrei.
- **Conturi demo pentru testat** (cu `docker compose up --build`, parola `demo12345`): `ioana@wavez.demo` (fan), `mama@wavez.demo` și `andrei@wavez.demo` (părinte și copil de 15 ani, deja legați), `lena@wavez.demo` (limba germană), `artist@wavez.demo` (artistul `luna-valcu`), `organizator@wavez.demo`. Pe site-ul public parola e alta: cere-o lui Ayan.

**Partea ta: brandul, rolurile, părinții și pitch-ul.**

**Fișierele tale noi:** `frontend/src/pages/family/**`, `frontend/src/components/family/**`, `frontend/src/pages/general/Notifications.tsx`. Rămân ale tale layout-ul, `components/ui/**`, `brand.ts`, `public/**`, `README.md` și `docs/PITCH.md`.

**P1: intră în demo**
1. **Brandul WAVEZ:** în `brand.ts`, numele devine `WAVEZ`, cu sloganul „Locul în care artiștii se întâlnesc cu fanii lor”. Schimbă logo-ul, titlul din manifest și textele din subsol și din „Despre”. Festivalul fictiv rămâne „VALURI Festival 2027”: e un eveniment găzduit pe WAVEZ.
2. **Meniul pe roluri** (`Layout.tsx`, cu `useAuth().user`):
   - **toți:** Evenimente, Calendar, Comunitate (`/comunitate`), Hartă;
   - **om logat:** Bilete, Portofel (`/portofel`), Puncte (`/puncte`), Familie (`/familie`);
   - **artist:** Studio (`/studio`); **organizator:** Tablou live (`/organizator`).
   Pe telefon, o bară jos cu cele 4–5 destinații folosite cel mai des.
3. **Clopoțelul de notificări,** în antet: numărul celor necitite și un panou cu ultimele (`getNotifications`, cerute din nou la 5 secunde cât timp fila e vizibilă). O notificare nouă apare și ca mesaj scurt pe ecran. Pagina `/notificari` le arată pe toate.
4. **Zona părinților** (`/familie`, `Family.tsx`):
   - **părintele** apasă „Adaugă copilul”, primește un cod (`createFamilyInvite`) și i-l dă copilului;
   - **copilul** introduce codul (`joinFamily`);
   - **cardul copilului:** „În festival” sau „În afara festivalului”, ultima trecere pe la poartă cu ora, și istoricul (`getChildGateEvents`). Se actualizează singur.
   E momentul central din demo: când poarta scanează brățara, cardul și notificarea trebuie să se schimbe sub ochii juriului.
5. **Ce vede părintele și ce nu:** un text scurt în pagină, „Vezi doar intrarea și ieșirea pe la poartă, nu locul în care se află copilul”.
6. **Pitch-ul și demo-ul** (`docs/PITCH.md`): rescrie-le pe povestea din `docs/WAVEZ.md` (cei 6 pași), cu cine vorbește la fiecare pas și ce facem dacă montajul nu merge (simulatorul `/poarta`).

**P2: întregește promisiunea**
7. **Reclame filtrate pe vârstă:** o componentă de sponsor cu reclame fictive, fiecare cu o categorie (`general`, `alcohol`, `betting`, `tobacco`). Un cont de minor și un vizitator nelogat văd doar `general`. Pune-o pe Acasă și scrie regula în „Despre”.
8. **Acasă pe roluri:** o bandă sus care se schimbă după om: fan („Artiștii tăi”), părinte (starea copilului), artist (spre Studio), organizator (spre Tablou).
9. **Părintele rezervă autobuzul pentru copil:** în cardul copilului, un link spre `/transport` și, după cumpărare, „Dă biletul copilului” (`assignTicket`).
10. **„Despre”:** cele patru roluri și ce primește fiecare, plus ce e simulat (bani, date live, notificări).

**P3**
11. Ecran de bun venit la primul login, cu alegerea limbii și a artiștilor de urmărit.

**Cifrele din pitch:** „unul din cinci participanți e minor” are nevoie de o sursă pe care o putem cita. Fără sursă, spune „mulți participanți sunt minori”.

**Depinzi de:** Ayan (`/family`, `/me/notifications`, câmpul `role`). Până apar, construiește cu date de probă în componentă. Issue-urile #40 și #43 rămân ale tale.

## Schimbări din core care te privesc (de la Ayan, 12 dec)

Citește-le înainte de task-uri.

**Ai de făcut: issue #43** (`gh issue view 43`)
- `frontend/index.html` are acum descrierea și tag-urile `og:*` pentru previzualizarea linkului. `og:image` arată spre `https://valuri.onrender.com/og-image.png`.
- `og-image.png`, `manifest.webmanifest` și iconițele nu sunt pe `main`. Urcă-le în `frontend/public/`.
- Lasă manifestul și `apple-touch-icon` legate din Layout. Nu sunt în `index.html`, pentru că un manifest care lipsește dă eroare în consolă pe fiecare pagină.

**De știut, fără nimic de schimbat**
- **Paginile de cont** (`/autentificare`, `/inregistrare`, `/cont`) sunt ale lui Ayan și folosesc acum tokenii temei și componentele din `components/ui` (issue #32, închis).
- **Header:** dacă nu e deja, arată „Contul meu” (`/cont`) când `useAuth().user` există, altfel „Intră în cont” (`/autentificare`). `useAuth()` e în `src/state/AuthContext.tsx`.
- **`index.html` e al lui Ayan.** Pentru schimbări acolo, deschide un issue.
- **Site-ul public:** https://valuri.onrender.com. Fiecare merge pe `main` se publică singur în câteva minute, deci `main` trebuie să meargă mereu.
- **Baza de date:** conturile, coșurile, comenzile, biletele și stocul stau în PostgreSQL (în Docker) sau SQLite (local, fără configurare). După pull: `pip install -r requirements.txt` în `backend/`, sau `docker compose up --build`.
- **Locațiile au nume noi** (Art. 9.1): Scena Dunelor (`scena-dunelor`), Faleza Valurilor (`faleza-valurilor`), Curtea cu Nuci (`curtea-cu-nuci`). Scena Plajei rămâne. Trei evenimente au slug nou: `luna-valcu-faleza-10-iul`, `seara-de-jazz-curte-12-iul`, `balkan-night-curte-19-iul`.

## Task-uri, în ordine

1. **Brandul fictiv** (`brand.ts`, `index.css`):
   - nume (de lucru „VALURI”, îl poți schimba doar în `brand.ts`), paletă, fonturi, tokeni Tailwind v4 (`@theme`);
   - temă light/dark;
   - logo SVG simplu, desenat de noi, în `public/`.
2. **Componentele UI** (`components/ui/`), **prioritare**, pentru că Robert, Alex și Onete le folosesc:
   - `Button`, `Card`, `Badge`, `Input`, `Select`, `Checkbox`, `Tabs`, `Dialog`, `Spinner`, `EmptyState`, `ErrorState`;
   - `QuantityStepper` (`−`/`+`);
   - `Price`: formatează RON și afișează „include comisioane”.
   - **Anunță echipa** când sunt pe `main`.
3. **Layout-ul** (`components/layout/`):
   - header cu navigare (Evenimente, Calendar, Hartă, Cazare, FAQ), coșul cu numărul de produse (`useCart().itemCount`) și „Cumpără bilet”;
   - meniu pe mobil, footer, link „Sari la conținut”;
   - lasă `<AssistantWidget />` montat.
4. **`About.tsx` și `NotFound.tsx`:** pagina „Despre proiect” (ce am construit și de ce, cu link spre principiile din RECON) și un 404 prietenos.
5. **Accesibilitate și performanță:**
   - audit Lighthouse și axe pe paginile principale, cu problemele raportate ownerilor;
   - comparația cu originalul (număr de request-uri, JS, scor) trecută în `docs/PITCH.md`.
6. **`README.md` și `docs/PITCH.md`:**
   - pitch de 3–5 minute pe criteriile juriului (impact 30, funcționalitate 25, originalitate 20, aplicabilitate 15, prezentare 10);
   - scriptul demo-ului, pas cu pas, cu momentele de demo ale fiecărui coleg (sunt la finalul fiecărui `docs/team/*.md`);
   - un plan B dacă pică rețeaua sau API-ul AI.
7. **`AI_USAGE.md`:** la final verifici că fiecare și-a completat secțiunea (cerut de Art. 5.2).

## Pentru demo

Tu prezinți: problema (din RECON), soluția, demo-ul live după script și cifrele de performanță și accesibilitate.

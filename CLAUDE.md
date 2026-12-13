# VALURI: proiect HACKSTAGE 2026

Construim versiunea **noastră** a unei aplicații de stațiune sau festival pe litoral: bilete, calendar, hartă, coș, checkout simulat și asistent AI.

**Hackathon:** HACKSTAGE 2026, 12–13 decembrie 2026, București, 24 de ore.

**Punctul de plecare** e analiza pasivă a nibiru.net (partener al evenimentului), făcută cu REA și Chrome DevTools:
- `docs/RECON.md`: raportul;
- `docs/RECON_PROCESS.md`: cum s-a făcut analiza.

**Criteriile de jurizare:**

| Criteriu | Pondere |
|---|---|
| Impact | 30% |
| Funcționalitate | 25% |
| Originalitate | 20% |
| Aplicabilitate | 15% |
| Prezentare | 10% |

## Când cineva scrie „eu sunt X” (sau „sunt X”, „I am X”)

X este unul dintre: **Ayan, Robert, Alex, Petru, Onete, Denis**.

1. Citește `docs/WAVEZ.md` (direcția de acum), apoi `docs/team/<x>.md` (numele cu litere mici; secțiunea „WAVEZ: task-urile tale noi” vine prima), apoi `docs/API_CONTRACT.md` și secțiunile din `docs/RECON.md` indicate în task.
2. Pregătește branch-ul:
   - `git checkout main && git pull`
   - apoi `git checkout -b feat/<x>`, sau `git checkout feat/<x> && git merge main` dacă branch-ul există deja.
3. **Verifică issue-urile lui X pe GitHub:** `gh issue list --assignee <github-X> --state open` (numele de GitHub sunt în tabelul de mai jos).
   - Citește-le (`gh issue view <nr>`) și rezolvă-le **înaintea** task-urilor din `docs/team/<x>.md`, pentru că sunt cereri venite de la colegi după ce s-a lucrat deja.
   - Commit-ul care rezolvă un issue are în mesaj `Closes #<nr>`, ca issue-ul să se închidă singur când ajunge pe `main`.
4. Spune-i omului, pe scurt, ce vei face și în ce ordine (întâi issue-urile, apoi task-urile). Apoi **începe**, fără să mai aștepți alte instrucțiuni.
5. Modifică **doar fișierele lui X** (vezi tabelul de mai jos).
   - Dacă ai nevoie de o schimbare într-un fișier al altcuiva sau într-un fișier comun, **nu o face** și nu-i scrie omului un mesaj de transmis. **Deschide un issue pe GitHub, atribuit ownerului:** `gh issue create --assignee <github-owner> --title "..." --body "..."`. În corp: problema, fișierele, propunerea concretă.
   - Până atunci, folosește un fallback local în fișierele lui X.
6. După fiecare task terminat:
   - verifică: `npm run build` în `frontend/`, iar pentru backend pornește serverul și apelează endpoint-ul;
   - fă commit pe `feat/<x>`;
   - adaugă un rând în secțiunea lui X din `AI_USAGE.md`.
7. Push și PR (`gh pr create --base main`) numai când omul cere. Fiecare face merge la propriul PR, după ce build-ul trece.

Dacă nu e clar cine e omul, întreabă: „Cine ești: Ayan, Robert, Alex, Petru, Onete sau Denis?”

**La fiecare pull pe parcurs** (omul cere „dă pull” sau „vezi dacă e ceva nou”): după merge-ul din `main`, verifică din nou issue-urile deschise ale lui X și spune-i ce e nou. Recitește și secțiunile „WAVEZ: task-urile tale noi” și „Schimbări din core care te privesc” din `docs/team/<x>.md`: acolo stă, pe scurt, ce s-a schimbat în backend și în contract și ce are X de făcut, ca să poți răspunde când omul întreabă despre ce e vorba într-un issue.

| Cine | GitHub |
|---|---|
| Ayan | `selimayann` |
| Robert | `rbrt77` |
| Alex | `AlexInod` |
| Petru | `PeTruStEfAN21` |
| Onete | `Axelu7` |
| Denis | `Denis8480` |

## WAVEZ: direcția de acum (12 dec)

**Aplicația se numește WAVEZ** și nu mai e doar un site de bilete: e locul în care artiștii se întâlnesc cu fanii lor, cu roluri de fan, părinte, artist și organizator. Ce am construit până acum rămâne și devine partea de bilete și de ziua festivalului.

- **Citește `docs/WAVEZ.md`** înainte de orice: povestea, cine ce face și drumul de demo.
- **Apoi `docs/WAVEZ2.md`** (12 dec, seara): „găsește-ți oamenii” și fără semnal, asistentul cu voce Zirka, planetele și aplicația de Android. Task-ul fiecăruia e în `docs/team/<x>.md`, secțiunea „WAVEZ 2”, și are prioritate. Tot acolo e tabelul cu fișierele noi ale fiecăruia. **Serverul WAVEZ 2 e pe `main`** (locație, grupuri, coduri Bluetooth, reduceri, planete), cu rutele din `App.tsx` înregistrate și pagini goale pentru fiecare.
- **Task-urile noi ale fiecăruia** sunt în `docs/team/<x>.md`, în secțiunea „WAVEZ: task-urile tale noi”. Au prioritate față de task-urile vechi din același fișier.
- **Treptele:** P1 intră în demo, P2 întregește promisiunea, P3 dacă rămâne timp. Nu trece la P2 până nu merge P1 cap-coadă.
- **Contractul** e în `docs/API_CONTRACT.md`, partea „WAVEZ”. Tipurile și funcțiile din `types.ts` și `client.ts` sunt deja scrise, iar rutele și routerele noi sunt deja înregistrate.
- **Numele vechi „FanWave” nu se mai folosește** în aplicație sau în documente.
- **Nucleul WAVEZ e pe `main`** (roluri, familie, poartă, notificări, portofel, puncte, abonamente, `docstore`, presale, revânzare, biletul dat copilului). Fiecare `docs/team/<x>.md` are rândul „Gata de la Ayan”, cu ce poate folosi X acum.
- **Conturi demo:** `ioana`, `mama`, `andrei`, `lena`, `artist` și `organizator`, toate `@wavez.demo`. Cu `docker compose up --build` parola e `demo12345`, iar cheia porții e `poarta-local`. Pe site-ul public, parola și cheia sunt doar în pagina Render (`DEMO_PASSWORD`, `GATE_API_KEY`): nu se scriu în repo, în issue-uri sau în commit-uri.

## Echipa și cine ce deține

| Cine | Partea | Fișierele lui |
|---|---|---|
| **Ayan** | Core backend: catalog, coș, prețuri transparente, rezervarea din coș, checkout simulat, comenzi, bilete. Plus contractul, Docker și infrastructura: bază de date, conturi, limite de request-uri, teste, CI. | `backend/app/core/**`, `backend/app/routers/{catalog,cart,checkout,tickets}.py`, `backend/app/data/events.json`, `backend/app/main.py`, `frontend/src/api/**`, `frontend/src/state/**`, `frontend/src/App.tsx`, `docs/API_CONTRACT.md`, `backend/app/routers/auth.py`, `backend/tests/**`, `frontend/src/pages/account/**`, `frontend/src/components/account/**`, `.github/workflows/**`, `Dockerfile` (deploy), `render.yaml`, `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `**/.dockerignore`, **WAVEZ:** `backend/app/routers/{family,wallet,loyalty,market}.py`, `backend/app/data/{rewards,wallet_menu,tiers}.json`, `frontend/vite.config.ts`, `docs/WAVEZ.md` |
| **Robert** | Descoperire: acasă, evenimente, calendar, pagina evenimentului cu alegerea biletelor, artist, căutare | `frontend/src/pages/discovery/**`, `frontend/src/components/discovery/**`, **WAVEZ:** `backend/app/community/**`, `backend/app/routers/community.py`, `backend/app/data/community.json`, `frontend/src/pages/community/**`, `frontend/src/components/community/**`, **Autobuze (#276):** `backend/app/buses/**`, `backend/app/routers/buses.py`, `backend/app/data/buses.json`, `frontend/src/pages/drum/Buses*.tsx`, `frontend/src/components/drum/**` |
| **Alex** | Coș, checkout, confirmare, portofelul de bilete (QR, personalizare, check-in, partajare) | `frontend/src/pages/checkout/**`, `frontend/src/components/checkout/**`, **WAVEZ:** `frontend/src/pages/wallet/**`, `frontend/src/components/wallet/**` |
| **Petru** | Asistentul AI (Claude): backend și widget de chat | `backend/app/assistant/**`, `backend/app/routers/assistant.py`, `frontend/src/components/assistant/**`, **WAVEZ:** `hardware/**`, `backend/app/ai/**`, `backend/app/studio/**`, `backend/app/routers/studio.py`, `frontend/src/pages/{studio,gate}/**`, `frontend/src/components/studio/**` |
| **Onete** | Hartă, locații, FAQ, regulament, camping, mese, padel | `backend/app/content/**`, `backend/app/routers/{places,bookings,content}.py`, `backend/app/data/{bookables,places,locations,faq}.json`, `backend/app/data/regulament.md`, `frontend/src/pages/places/**`, `frontend/src/components/places/**`, **WAVEZ:** `backend/app/festival/**`, `backend/app/routers/festival.py`, `backend/app/data/{transport,lodging,zones}.json`, `frontend/src/pages/festival/**`, `frontend/src/components/festival/**` |
| **Denis** | Design system, brand fictiv, layout, accesibilitate, performanță, pitch și demo | `frontend/src/components/layout/**`, `frontend/src/components/ui/**`, `frontend/src/brand.ts`, `frontend/src/index.css`, `frontend/src/pages/general/**`, `frontend/public/**`, `README.md`, `docs/PITCH.md`, **WAVEZ:** `frontend/src/pages/family/**`, `frontend/src/components/family/**` |

**Fișierele comune** au un singur owner. Le schimbă doar el:
- `API_CONTRACT.md`, `types.ts`, `client.ts`, `App.tsx`, `main.py`, `CartContext.tsx`, `AuthContext.tsx`: Ayan
- `Layout.tsx`: Denis

**Toate rutele și routerele sunt deja înregistrate**, deci nimeni nu trebuie să editeze `App.tsx` sau `main.py` ca să-și adauge pagina.

**`AI_USAGE.md` și `CLAUDE.md`:** fiecare scrie doar în secțiunea lui din `AI_USAGE.md`. `CLAUDE.md` se schimbă doar dacă echipa e de acord.

## Reguli obligatorii (regulament)

- **Nu copia cod, CSS sau texte de pe nibiru.net** (Art. 5.2, 8.2). `RECON.md` descrie doar comportamentul, iar noi îl reimplementăm de la zero.
- **Materialele publice NIBIRU (decizia echipei, 13 dec):** avem acordul lui Andrei Șelaru, CEO Beach, Please!, să folosim ce e public pe nibiru.net (de exemplu logo-ul NIBIRU, în `backend/app/data/nibiru-logo.svg`, pe merch-ul de demo). Fișierele se descarcă o singură dată și le servim noi: aplicația nu face request-uri către nibiru.net. Logo-urile sponsorilor de pe site sunt ale altor firme, deci nu intră în acord. Notează sursa fiecărui fișier luat.
- **NIBIRU și artiștii reali (decizia echipei, #191, #197):** planeta principală se numește NIBIRU, iar pe ea sunt artiștii reali din line-up-ul NIBIRU 2027. Pe celelalte planete evenimentele sunt inventate, cu artiști reali, și scriu că sunt demo. Datele, scenele și prețurile din aplicație sunt pentru demo. Tot nu copiem poze, texte sau cod de pe nibiru.net, nu punem citate sau postări în gura artiștilor reali (postările din comunitate se văd ca exemplu), iar pozele artiștilor apar doar cu drepturi clare și sursa notată. Logo-urile din aplicație: Beach, Please!, pe planeta lui, și NIBIRU (vezi mai sus). Slug-urile vechi (`valuri`, `luna-valcu` etc.) rămân identificatori interni.
  - Pentru imagini folosim placeholdere: gradient, SVG-uri desenate de noi, sau fotografii libere de drepturi cu sursa notată.
- **Plățile sunt doar simulate.** Fără procesatori reali (Netopia, BT iPay etc.), fără date de card și fără niciun request către nibiru.net.
- **`AI_USAGE.md`** se actualizează la fiecare parte generată de AI (Art. 5.2).
- **Secretele** stau în `backend/.env`, care e în `.gitignore`. Nu pune chei în cod sau în commit-uri.

## Stack și rulare

**Backend:** Python FastAPI. Catalogul vine din JSON-urile din `backend/app/data/`. Conturile, coșurile, comenzile, biletele și stocul stau în baza de date: PostgreSQL în Docker, SQLite local (`backend/.state/valuri.db`, se creează singur, fără configurare).
```
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env        # apoi pune ANTHROPIC_API_KEY
.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

**Frontend:** Vite, React 19, TypeScript, Tailwind v4, react-router, lucide-react, qrcode.react.
```
cd frontend
npm install
npm run dev                   # http://localhost:5173, /api trimis prin proxy la :8000
```

**Teste backend** (rulează pe o bază goală, în memorie, nu ating datele tale):
```
cd backend
.venv\Scripts\pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest -q
```

**Asistentul AI:** Claude prin Messages API (SDK `anthropic`), modelul `claude-opus-5-5`.

### Docker (toată aplicația dintr-o comandă)

Lucrăm și cu Docker: demo-ul și testele de integrare rulează cu el. Trebuie să ai Docker Desktop pornit.
```
copy backend\.env.example backend\.env     # o singură dată; pune ANTHROPIC_API_KEY
docker compose up --build                  # aplicația: http://localhost:8080, API: http://localhost:8000/docs
docker compose down                        # oprește; datele rămân în volumul „pgdata”
docker compose down -v                     # oprește și ȘTERGE datele de demo (conturi, comenzi, bilete, stoc)
```

**Cum e făcut:**
- **`db`:** PostgreSQL 18. Ține conturile, sesiunile, coșurile, comenzile, biletele și stocul, în volumul `pgdata`. Nu e expus în afara rețelei Docker.
- **`backend`:** imagine Python cu uvicorn pe `:8000`. Citește `backend/.env` dacă există și se leagă la `db` prin `DATABASE_URL`, pus de `docker-compose.yml`. Tabelele se creează singure la pornire.
- **`frontend`:** build Vite servit de nginx pe `:8080`. Nginx trimite `/api/*` la containerul `backend`, iar orice altă rută întoarce `index.html` (react-router).
- **Pentru dezvoltare** e mai rapid fără Docker (`npm run dev` și `uvicorn --reload`). Docker e pentru a verifica că totul merge împreună și pentru demo.

**Reguli pentru Claude, oricine ar fi omul:**
- **Dependență nouă** (`npm install X` în `frontend/` sau o bibliotecă Python nouă): trebuie să ajungă în `frontend/package.json` + `package-lock.json`, respectiv în `backend/requirements.txt`, cu versiune fixă. Docker le instalează doar de acolo; ce instalezi doar local nu va exista în container.
- **Variabilă de mediu nouă:** se adaugă în `backend/.env.example`, cu un comentariu. Valorile reale stau doar în `backend/.env`.
- **Fișiere noi de date:** se pun sub `backend/app/data/`, care e deja copiat în imagine. Nu citi fișiere din afara `backend/app/`.
- **Nu schimba** `docker-compose.yml`, Dockerfile-urile sau `nginx.conf`. Sunt ale lui Ayan. Dacă ai nevoie de un port, un serviciu sau o setare nouă, spune-i omului să-i ceară lui Ayan.
- **Înainte de PR**, dacă ai schimbat dependențe sau configurare, verifică `docker compose up --build`: aplicația pe `:8080` și `/api/health` trebuie să răspundă.

### Deploy public

**Site-ul public: https://valuri.onrender.com**

- **Cum e făcut:** `Dockerfile` din rădăcină construiește un singur container: backend-ul servește și build-ul de frontend. `render.yaml` descrie aplicația și baza PostgreSQL pentru Render. Cu `autoDeploy`, fiecare merge pe `main` se publică singur.
- **Deci `main` trebuie să meargă mereu.** Nu da merge cu verificările roșii.
- **Secretele** de pe platformă (`ANTHROPIC_API_KEY`, `TICKET_SECRET`) se pun doar în pagina Render, niciodată în `render.yaml` sau în cod.
- **Nu schimba** `Dockerfile` din rădăcină sau `render.yaml`. Sunt ale lui Ayan.

### Conturi, bază de date și verificări automate

- **Utilizatorul logat:** în frontend se ia DOAR din `useAuth()` (`src/state/AuthContext.tsx`), iar în backend din dependențele `auth.optional_user` și `auth.require_user` (`app/core/auth.py`). Nu scrie alt mecanism de login și nu ține tokenuri în `localStorage`.
- **Comenzile și biletele** se deschid doar cu tokenul comenzii sau din contul cumpărătorului. `src/api/client.ts` ține minte tokenul și îl trimite singur, deci folosește funcțiile lui (`getOrder`, `getTicket`, `personalizeTicket`, `checkinTicket`) și nu scrie fetch-uri proprii. Pe bilet, `can_manage` spune dacă omul e cumpărătorul.
- **Codul de confirmare e simulat** (apare pe ecran ca demo). Nu adăuga trimitere reală de emailuri sau SMS-uri.
- **Baza de date:** tabelele sunt în `app/core/db.py` (al lui Ayan). Dacă partea ta are nevoie de date care se schimbă și trebuie păstrate, nu-ți face fișiere proprii: spune-i omului să-i ceară lui Ayan un tabel.
- **GitHub Actions** (`.github/workflows/ci.yml`) rulează la fiecare PR testele de backend pe PostgreSQL, build-ul de frontend și build-ul Docker. Dacă verificările sunt roșii, repară înainte de merge. Local: `python -m pytest -q` în `backend/` și `npm run build` în `frontend/`.
- **Rute noi care costă sau pot fi abuzate** (de exemplu apeluri către AI): spune-i omului să-i ceară lui Ayan o limită în `app/core/ratelimit.py`.

## Cum se lucrează în paralel fără să ne blocăm

- **Contractul e fixat de la început.** Frontend-ul folosește tipurile și funcțiile din `src/api/`. Până când backend-ul lui Ayan e gata, fiecare își poate pune date de test locale în fișierele lui.
- **Prima prioritate a lui Ayan:** endpoint-urile GET pentru evenimente, ca să-i deblocheze pe Robert și pe Alex.
- **Prima prioritate a lui Onete:** `content/store.py`, ca să-l deblocheze pe Petru.
- **Componentele UI ale lui Denis** (Button, Card, PriceBreakdown etc.) apar în `components/ui/`. Până atunci, ceilalți folosesc Tailwind simplu și le înlocuiesc când apar.
- **Faceți merge din `main` des:** `git pull origin main`, apoi `git merge main` pe branch-ul vostru.
- **Commit-urile** să fie mici, cu mesaje în română, de forma: „Robert: pagina evenimentului cu selectorul de bilete”.

## Hardware WAVEZ (poarta de festival)

- **Aplicația nu folosește Supabase.** Backend-ul nostru (FastAPI, al lui Ayan) răspunde pe aceeași rută ca să nu se schimbe firmware-ul; accesul la date e verificat în backend, deci regulile de mai jos despre RLS și `service_role` se aplică doar dacă cineva repornește varianta veche cu Supabase. Contractul: `docs/API_CONTRACT.md`, „Familie, brățară, poartă și notificări”.
- **Documentația:** `hardware/README.md` e sursa de adevăr pentru pini, protocol și formatul datelor. Citește-l **înainte** de orice modificare care atinge `gate_events`, notificările de intrare/ieșire sau firmware-ul din `hardware/firmware/`.
- **Contractul fix cu ESP32:** `POST /rest/v1/gate_events` cu corpul `{"fan_name","event","gate"}`, unde `event` ∈ {`intrat`, `iesit`, `trecere_fara_scanare`}. Formatul nu se schimbă decât dacă se actualizează în același timp firmware-ul, `hardware/README.md` și `hardware/CHANGELOG.md`.
- **Numele fanilor** trebuie să fie identice în 3 locuri: `FANS` din UNO, `FANS` din ESP32 și `fan_devices.display_name`. Comparația e case-insensitive.
- **Securitate:**
  - niciodată cheia `service_role` în firmware sau în frontend; ESP32 folosește doar cheia publică, cu o policy de insert;
  - **nu se comit niciodată valori reale** în `WIFI_SSID`, `WIFI_PASS`, `NTFY_*`, `SUPABASE_URL` și `SUPABASE_KEY` din fișierele `.ino`. În repo rămân valorile de exemplu; cele reale se pun doar local, înainte de upload pe placă.
- **GDPR și minori:** părintele vede doar copiii legați de el; organizatorul vede doar date agregate și alerte; fiecare fan își vede propriul istoric. RLS e obligatoriu pe orice tabel nou.
- **Orice schimbare de pini sau de protocol** se notează în `hardware/README.md` (tabelele de pini) și în `hardware/CHANGELOG.md`.
- **Compilarea firmware-ului:**
  - UNO și ATmega: board „Arduino Uno”, biblioteca MFRC522;
  - ESP32: board „ESP32 Dev Module”, Partition Scheme „Huge APP (3MB No OTA)”, NimBLE-Arduino 2.x.
- **Ce urmează** (nu se implementează fără cerere explicită): `hardware/ROADMAP.md`.
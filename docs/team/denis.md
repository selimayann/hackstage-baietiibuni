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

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

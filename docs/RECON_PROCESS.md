# Cum am analizat nibiru.net (REA și Chrome DevTools)

Contextul pentru echipă: de unde vine `docs/RECON.md`, cu ce unelte și în ce limite. Analiza a fost făcută pe 12 decembrie 2026 de Ayan, cu Claude Code.

## Limitele pe care le-am respectat

**Organizatorii permit analiza nibiru.net,** pentru că NIBIRU e partener al evenimentului. `robots.txt` permite tot și are `sitemap.xml`.

**Doar analiză pasivă:**
- pagini publice, `sitemap.xml`, bundle-urile JS/CSS;
- request-urile pe care browserul le face singur când navighezi ca vizitator;
- 1–2 secunde între request-uri, câte o pagină pe tip de rută (~24 de pagini, 67 de fișiere JS/CSS).

**Ce n-am făcut:** fuzzing sau scanare, ocolirea autentificării, request-uri falsificate sau repetate, conturi noi, adăugare în coș, trimitere de formulare, checkout sau plată.

**Ce nu folosim în aplicație:** codul lor (Art. 5.2, 8.2) și textele, pozele sau mărcile lor (Art. 9.1). Din analiză păstrăm doar *comportamentul*, ca să-l reimplementăm mai bine.

## Pașii

1. **Pasul 0, uneltele.** REA (serverul MCP `rea` și skill-ul `reverse-engineer-anything`) mergea, cu Ghidra disponibil. IDA, JADX și Kuna lipseau, dar nu erau necesare pentru un site.
2. **Descărcare statică.** Am luat:
   - `sitemap.xml` (214 URL-uri RO) și `robots.txt`;
   - câte o pagină HTML pe tip de rută;
   - toate chunk-urile JS/CSS de pe homepage.

   Din HTML am extras datele RSC (React Server Components), din care s-au dedus câmpurile modelelor.
3. **Căutare în bundle-uri** [B]: operațiile GraphQL (`query`/`mutation`, peste 70), rutele `/api/*`, integrările din CSP și textele vizibile.
4. **REA pe bundle-uri** [REA]: `analyze_javascript_application` pe folderul de bundle-uri.
   - **Prima rulare** a găsit rutele ascunse (`/azi`, `/tickets`, `/presale`, `/profile`, `/checkout/confirmation` etc.).
   - **A doua rulare,** pe tot site-ul, a depășit memoria investigației.
   - **Ultima rulare,** doar pe cele două bundle-uri de checkout, e exportată în `docs/rea-evidence-checkout.json` (dovezile REA, fără cod sursă).
5. **Chrome DevTools, trafic live** [LIVE], într-un tab separat, închis la final:
   - **Calendar și pagina evenimentului:** au confirmat canalele de date (RSC, server actions, `/api/graphql`, `/api/eps`), CSRF-ul și `x-nibiru-request`, plus răspunsurile `NibiruEvent` și `AvailableCampingStructures`.
   - **`/checkout` cu coșul gol:** cronometrul de 5:00, formularul, plata BT iPay, `CountryRegions`, `GetCustomer`.
   - **`/harta`:** widget OMNIS pe OpenStreetMap, 182 de standuri, 12 categorii.
6. **Raportul** (`docs/RECON.md`): fiecare concluzie are sursa notată ([LIVE], [B], [RSC], [REA], [S], [H], [P]).

## Ce s-a întâmplat pe parcurs (de știut)

- **Prima dată, Chrome DevTools nu s-a conectat.** Primul raport a fost doar static. A doua oară a mers, după activarea remote debugging în Chrome (`chrome://inspect/#remote-debugging`).
- **Tab-ul „izolat” nu a pornit.** Pagina s-a deschis în profilul de Chrome al lui Ayan, logat pe site. Datele personale apărute în formular **nu** sunt în niciun fișier, iar capturile cu cookie-uri au fost șterse.
- **Dovezile din prima rulare REA** (`ev_8d0c6ec0…`) nu au fost exportate înainte de repornirea serverului REA, deci s-au pierdut. Concluziile lor sunt totuși în raport.

## Cum refaci o verificare, dacă ai nevoie

1. Pornește Chrome cu remote debugging, apoi în Claude Code: „deschide un tab nou cu chrome-devtools pe `<url>` și listează request-urile”.
2. **Doar navigare ca vizitator:** fără formulare, coș, conturi sau plăți.
3. **Nu salva** cookie-uri, token-uri sau date personale în proiect.
4. Pentru REA: „rulează REA `analyze_javascript_application` pe `<folder>` cu `source_paths` pe chunk-urile relevante”, apoi `export_evidence_bundle` și `close_binary`.

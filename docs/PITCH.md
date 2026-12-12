# VALURI: pitch, demo și plan B

**Deck-ul de prezentare** (7 slide-uri, cu notele vorbitorului): https://claude.ai/artifact/X2w1t9PBzgCjEp2Bk9nZJR (privat până îl partajează Denis).

Owner: Denis. Pitch de **4 minute** + demo live, construit pe criteriile juriului:
impact 30% · funcționalitate 25% · originalitate 20% · aplicabilitate 15% · prezentare 10%.

---

## 1. Cifrele (Lighthouse, mobil, pagina de start, 12 decembrie 2026)

| | Originalul (nibiru.net) | VALURI, prima măsurătoare | VALURI acum (12 dec., 11:05) | Diferența (acum) |
|---|---|---|---|---|
| Performanță | 69 | 100 | **65** → de remăsurat după #53 | |
| Accesibilitate | 83 | 91 | **100** (96–97 pe Hartă și Eveniment, vezi #53, #54) | +17 |
| Request-uri | 85 | 6 | **20** | de **4×** mai puține |
| Date transferate | 13,2 MB | 121 KB | **1,0 MB** | de **13×** mai puțin |
| JavaScript | 31 fișiere, 711 KB | 105 KB | **140 KB** | de **5×** mai puțin |
| Primul conținut (FCP) | 2,6 s | 0,8 s | **0,8 s** | de 3× mai repede |
| Conținutul principal (LCP) | 5,4 s | 0,8 s | **4,1 s** → de remăsurat după #53 | |
| Domenii terțe | 4 înainte de consimțământ (Cookiebot, Google Tag Manager, Google Ads), 8+ servicii de tracking după [RECON §1] | 0 | **0** | fără trackere |

**De ce a crescut față de prima măsurătoare:** pagina de start are acum fotografii mari (~700 KB, banner-ul singur 302 KB) și o animație pe banner. Issue-ul #53 le optimizează; după el se remăsoară performanța și LCP. Deck-ul folosește coloana „acum”.

**Cum am măsurat:** Lighthouse (mobil, throttling simulat), o singură rulare pe pagina publică a originalului, ca vizitator, fără a accepta cookie-urile.
VALURI rulat cu `vite preview` + backend-ul local. Diferența de rețea (CDN vs local) e neutralizată în mare parte de throttling-ul simulat,
dar cifrele de request-uri, KB și JS nu depind de rețea.

**Singura excepție de la „zero terți”:** pagina Hartă încarcă dalele de hartă de la OpenStreetMap (`tile.openstreetmap.org`), cu atribuire. Nu e tracking, sunt imaginile hărții.

**Paginile noastre (mobil, 12 dec., 11:05):** 12 pagini auditate. Accesibilitate 100 pe 9 din 12 (Hartă 96, Eveniment 97, FAQ 100); performanță 96–100 pe 9 din 12, mai puțin pe Acasă (65, #53), FAQ (83, layout shift, #54) și Hartă (91, dalele hărții).

---

## 2. Pitch-ul (4 minute)

**[0:00 – 0:30] Problema** *(Denis)*
> „Ați cumpărat vreodată un bilet de festival și ați aflat de comisioane abia în coș? Am analizat, pasiv și cu acordul organizatorilor,
> o aplicație reală de festival de pe litoral. Am găsit: comisioane care apar abia la final, un cronometru de rezervare care pornește cu coșul gol,
> 85 de request-uri, 13 MB la prima încărcare și opt servicii de tracking.”

**[0:30 – 1:00] Soluția** *(Denis)*
> „VALURI e versiunea noastră, reconstruită de la zero, pe șase principii: prețul final de la început, un singur coș pentru tot,
> un cronometru corect, bilet digital, un asistent AI care îți face planul de vacanță, și o aplicație ușoară și accesibilă.”

**[1:00 – 3:15] Demo live** *(după scriptul de mai jos)*

**[3:15 – 3:45] Cifrele** *(Denis, tabelul de mai sus pe ecran)*
> „De 14 ori mai puține request-uri, de 100 de ori mai puține date, conținutul în 0,8 secunde în loc de 5,4. Zero trackere.
> Accesibilitate WCAG 2.2 AA din prima zi: contrast, focus vizibil, navigare din tastatură.”

**[3:45 – 4:00] Aplicabilitate și încheiere** *(Denis)*
> „Tot ce ați văzut se poate aplica mâine pe orice platformă de ticketing: transparența prețului e o schimbare de afișare, nu de business.
> Mulțumim. Întrebări?”

**Ce acoperă fiecare criteriu:**

| Criteriu | Unde îl arătăm |
|---|---|
| **Impact 30%** | prețul final de la început (oamenii nu mai sunt surprinși la plată); aplicația ușoară merge pe orice telefon și pe 3G la mare |
| **Funcționalitate 25%** | fluxul complet: descoperire → coș combinat → checkout simulat cu rate → bilet QR → check-in |
| **Originalitate 20%** | asistentul AI care construiește un plan de 3 zile cu buget și îl pune în coș cu un click |
| **Aplicabilitate 15%** | analiza RECON pe o aplicație reală; fiecare îmbunătățire are în spate o observație documentată |
| **Prezentare 10%** | brand coerent, demo fluent, cifre măsurate, nu promise |

---

## 3. Scriptul demo-ului (pas cu pas, ~2 min 15 s)

**Înainte:** `docker compose up --build`, browser pe `http://localhost:8080`, zoom 125%, coșul gol, `localStorage` curat
(fereastră nouă, incognito). Pe al doilea tab: `/despre`, pentru cifre.

| # | Timp | Cine | Ce face | Ce spune |
|---|---|---|---|---|
| 1 | 0:00 | **Robert** | Acasă → un eveniment recomandat → alege **2 bilete** | „Prețul afișat e prețul final. Uitați: bilet, comision de emitere, de platformă, totul defalcat înainte de coș.” |
| 2 | 0:25 | **Robert** | Adaugă în coș | „Se adaugă în coș, iar numărul din header se actualizează.” |
| 3 | 0:35 | **Onete** | Hartă → filtru „Camping” → un loc → adaugă o noapte; apoi o masă | „Camping și masă, în același coș cu biletul.” |
| 4 | 0:55 | **Ayan** | Coș: arată defalcarea și avertismentul de conflict de program | „Un singur coș pentru tot. Dacă masa se suprapune cu concertul, te anunțăm.” |
| 5 | 1:10 | **Alex** | Cronometrul cu prelungire → checkout → plată în rate (simulat) | „Cronometrul pornește doar acum, când ai ceva în coș, și se poate prelungi o dată. Plata e simulată.” |
| 6 | 1:30 | **Alex** | Confirmare → bilet: QR, personalizare pe nume, „Trimite unui prieten” | „Biletul e în portofel: QR, nume, check-in, partajare cu grupul.” |
| 7 | 1:45 | **Petru** | Asistentul: „Suntem 4 prieteni, 3 zile, buget 1500 lei de persoană, vrem rock și camping” → „Pune în coș” | „Asistentul face planul și îl pune în coș cu un click.” |
| 8 | 2:05 | **Petru** | Întrebare din regulament: „Pot intra cu cort propriu?” | „Răspunde din regulament, cu citat.” |
| 9 | 2:15 | **Denis** | Apasă Tab de pe pagina de start (apare „Sari la conținut”), navighează doar din tastatură până la un bilet | „Accesibilă complet din tastatură, cu focus vizibil.” |

---

## 4. Plan B

| Ce pică | Ce facem |
|---|---|
| **Wi-Fi-ul sălii** | Totul rulează local cu Docker, nu avem nevoie de internet, cu excepția asistentului AI. Hotspot de pe telefon pregătit. |
| **API-ul Claude** (rețea, limită, cheie) | Asistentul afișează că e indisponibil și restul aplicației merge. Petru arată **înregistrarea video** a scenariilor 7–8 (făcută înainte, în `docs/demo/`). |
| **Docker** | `uvicorn` + `npm run dev` pe același laptop (comenzile din `README.md`), aplicația pe `:5173`. |
| **Laptopul de demo** | Al doilea laptop cu proiectul deja pornit, pe aceeași versiune din `main`. |
| **Un pas din demo se blochează** | Cine prezintă spune „trecem mai departe” și sare la pasul următor; nu depanăm pe scenă. Datele de demo se resetează cu `docker compose down -v`. |
| **Timpul** | Dacă rămânem fără timp, sărim pașii 3 și 8; cifrele (pasul de la 3:15) nu se sar. |

**De pregătit înainte de jurizare (checklist):**
- [ ] `docker compose up --build` merge pe laptopul de demo, `/api/health` răspunde
- [ ] cheia `ANTHROPIC_API_KEY` în `backend/.env` pe laptopul de demo
- [ ] înregistrarea video a asistentului (pașii 7–8) și screenshot-uri cu fiecare pas
- [ ] o repetiție completă cronometrată, cu toți cei 6
- [ ] tabelul cu cifre deschis într-un tab separat
- [ ] **remăsurat** tabelul de la §1 pe versiunea finală din `main` (Lighthouse mobil pe `/`): fontul Anton și paginile noi adaugă câteva request-uri și KB

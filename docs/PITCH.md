# WAVEZ: pitch, demo și plan B

**Deck-ul de prezentare** (cu notele vorbitorului): https://claude.ai/artifact/X2w1t9PBzgCjEp2Bk9nZJR (privat până îl partajează Denis; se rescrie pe povestea WAVEZ).

Owner: Denis. Pitch de **4 minute** + demo live, pe povestea din `docs/WAVEZ.md`, construit pe criteriile juriului:
impact 30% · funcționalitate 25% · originalitate 20% · aplicabilitate 15% · prezentare 10%.

---

## 1. Cifrele (Lighthouse, mobil, pagina de start, 12 decembrie 2026, versiunea finală WAVEZ)

| | Originalul (nibiru.net) | WAVEZ | Diferența |
|---|---|---|---|
| Performanță | 69 | **100** (95–100 în 3 rulări) | +31 |
| Accesibilitate | 83 | **100** | +17 |
| Request-uri | 85 | **24** | de **3,5×** mai puține |
| Date transferate | 13,2 MB | **544 KB** | de **24×** mai puțin |
| JavaScript | 31 fișiere, 711 KB | **115 KB** | de **6×** mai puțin |
| Primul conținut (FCP) | 2,6 s | **0,8 s** | de 3× mai repede |
| Conținutul principal (LCP) | 5,4 s | **0,8 s** | de **6×** mai repede |
| Domenii terțe | 4 înainte de consimțământ (Cookiebot, Google Tag Manager, Google Ads), 8+ servicii de tracking după [RECON §1] | **0** | fără trackere |

**Cum am măsurat:** Lighthouse (mobil, throttling simulat) pe build-ul de producție, local. Originalul: o singură rulare pe pagina publică, ca vizitator, fără a accepta cookie-urile. WAVEZ: 3 rulări pe pagina de start, mediana.

**Celelalte pagini (mobil):** accesibilitate **100 pe toate cele 7 auditate** (Acasă, Evenimente, Eveniment, Hartă, FAQ, Familie, Despre). Performanță 90–97, mai puțin pe Hartă (80: dalele hărții OpenStreetMap). Best practices și SEO 100 (Hartă: best practices 96).

---|---|---|---|---|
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
> „Relația unui fan cu artistul lui se rezumă azi la un like și la un bilet. Merge la fiecare concert și tot un număr într-un raport rămâne.
> Mama lui, acasă, nu știe dacă a ajuns cu bine la festival. Iar organizatorul află că o zonă e prea aglomerată abia când e deja periculoasă.”

**[0:30 – 0:50] Soluția** *(Denis)*
> „WAVEZ e locul în care artiștii se întâlnesc cu fanii lor. O singură aplicație, patru roluri: fanul, părintele, artistul și organizatorul.
> Biletul, banii de la festival și comunitatea artistului stau în același loc, iar la poartă avem un montaj real, cu brățară și barieră laser.”

**[0:50 – 3:20] Demo live** *(scriptul de mai jos, 6 pași)*

**[3:20 – 3:45] Siguranță și cifre** *(Denis)*
> „Un cont de sub 18 ani nu vede reclame la alcool, pariuri sau tutun și nu poate cumpăra bere. Părintele vede doar intrarea și ieșirea, nu locația copilului,
> iar legătura se face doar cu acordul amândurora. Și e ușoară: pagina de start se încarcă în 0,8 secunde în loc de 5,4, cu de 24 de ori mai puține date și zero trackere.”

**[3:45 – 4:00] Aplicabilitate și încheiere** *(Denis)*
> „Poarta e făcută din piese de câțiva lei și vorbește cu aplicația printr-un singur request, deci orice festival o poate monta mâine.
> Fiecare funcție pornește de la o observație documentată pe o aplicație reală. Mulțumim. Întrebări?”

**Cifra despre minori:** nu spunem „unul din cinci participanți e minor” fără o sursă pe care o putem cita. Fără sursă, spunem „mulți participanți sunt minori”.

**Ce acoperă fiecare criteriu:**

| Criteriu | Unde îl arătăm |
|---|---|
| **Impact 30%** | părintele liniștit (pasul 4), organizatorul avertizat înainte de pericol (pasul 6), minorii protejați de reclame și alcool |
| **Funcționalitate 25%** | 6 pași cap-coadă pe aceeași aplicație: abonare, calendar, portofel, poartă reală, studio, tablou live |
| **Originalitate 20%** | poarta cu Arduino, RFID și laser care schimbă telefonul mamei sub o secundă; mesajele artistului traduse pentru fiecare fan |
| **Aplicabilitate 15%** | biletul cu QR, programul și harta se deschid și fără semnal (rețeaua pică exact la poartă: se arată în modul avion); hardware ieftin, un singur request de la poartă; analiza RECON pe o aplicație reală în spatele fiecărei funcții |
| **Prezentare 10%** | o poveste cu personaje (Ioana, mama lui Andrei), brand coerent, cifre măsurate, nu promise |

---

## 3. Scriptul demo-ului (6 pași, ~2 min 30 s)

**Înainte:**
- `docker compose up --build` cu `DEMO_SEED=1` (conturile demo: fan, părinte cu copil minor, artist, organizator; parola în `DEMO_PASSWORD`, nu în repo);
- **ecranul mare:** laptopul, browser pe `http://localhost:8080`, zoom 125%;
- **telefonul mamei:** logat cu contul de părinte pe `/familie`, oglindit pe ecran sau ținut în cadrul camerei. Dacă nu avem telefon în aceeași rețea: o a doua fereastră a browserului, alături;
- **montajul lui Petru** alimentat, pe aceeași rețea cu laptopul, cu brățara lui Andrei la îndemână.

| # | Timp | Cine | Ce face | Ce spune |
|---|---|---|---|---|
| 1 | 0:00 | **Robert** | Contul Ioanei: urmărește un artist → sneak peek blocat „în premieră pentru abonați” → se abonează (simulat) → îl deschide; apar punctele | „Ioana află prima de piesa nouă. Abonamentul e simulat, iar punctele vin singure.” |
| 2 | 0:25 | **Robert** | Pe pagina artistului, la „Turneu”: concertele din alte orașe, marcate „extern” (Oradea, Suceava, Bratislava, Constanța, Viena) → „Vreau concert aici” pentru Cluj, pe aceeași pagină | „Toate concertele artistului într-un singur calendar. Iar Clujul tocmai a cerut un concert.” |
| 3 | 0:45 | **Alex**, apoi **Onete** și **Petru** | Alimentează portofelul și plătește o limonadă → harta cu aglomerația și apa → asistentul, în engleză: „Who's playing now?” | „Biletul și banii sunt în același loc, iar ce rămâne se întoarce în cont. Asistentul răspunde în limba ta.” |
| 4 | 1:15 | **Petru** și **Denis** | Andrei taie raza laser și apropie brățara → pe telefonul mamei apare „Andrei a intrat în festival”, iar cardul trece pe „În festival” → Andrei încearcă o bere din portofel și e refuzat (**Alex**) | „Poarta e reală. Mama află pe loc, sub o secundă, fără să-i urmărească locația. Iar un minor nu poate cumpăra alcool.” |
| 5 | 1:50 | **Petru**, apoi **Robert** | Studioul artistului: fanii pe țări, harta orașelor (Clujul a urcat), recomandările AI → scrie un mesaj → Ioana îl primește în română, un fan din Germania în germană | „Artistul își vede comunitatea și le scrie tuturor, fiecăruia în limba lui.” |
| 6 | 2:15 | **Onete** | Tabloul organizatorului (pornit de la 1:30, vezi mai jos): o zonă se umple → avertizarea „În 30 de minute, zona din fața scenei devine periculoasă” | „Organizatorul află cu jumătate de oră înainte. Datele de mulțime sunt simulate, scrie pe ecran.” |

**La pasul 4:** notificarea și cardul se schimbă sub o secundă după ce poarta trimite evenimentul (măsurat local: notificarea în ~30 ms, cardul în ~40 ms), pentru că aplicația le primește pe un flux deschis (SSE), nu le cere din când în când. Dacă fluxul cade (rețeaua sălii), aplicația revine singură la o cerere la 5 secunde: atunci Denis spune fraza pregătită cât timp se actualizează, nu așteaptă în tăcere.

**La pasul 2:** concertele externe nu se văd în `/calendar` în săptămâna festivalului (5–11 iulie), pentru că Luna Vâlcu le are în martie–iunie și septembrie. De aceea le arătăm pe pagina artistului, la „Turneu” (verificat la repetiția din 12 dec.).

**Între 0:45 și 1:15, în timpul pasului 3, după votul pentru Cluj:** Petru deschide sau reîncarcă `/studio` cu contul artistului, în fereastra lui. Votul reface recomandările AI (circa 8 secunde), deci studioul deschis înainte de vot nu ajută: pe scenă Petru ar aștepta în fața juriului. După votul Ioanei, nimeni nu mai votează la Luna Vâlcu până la pasul 5.

**Pe la 1:30, în timpul pasului 4:** Onete apasă „Se umple fața scenei” pe `/organizator`, în fereastra lui. Avertizarea apare după 20–55 de secunde, iar pasul 6 are doar 15, deci trebuie pornită din timp. După ce apare, rămâne pe ecran până la pasul 6.

---

## 4. Plan B

| Ce pică | Ce facem |
|---|---|
| **Montajul de la poartă** (WiFi, placă, cititor) | Petru deschide simulatorul `/poarta` și trimite același „Andrei / intrat / Poarta 1”. Pe telefonul mamei se întâmplă exact același lucru. |
| **Wi-Fi-ul sălii** | Aplicația rulează local cu Docker. Montajul și telefonul mamei trec pe hotspot-ul unui telefon, împreună cu laptopul. |
| **API-ul Claude** (rețea, limită, cheie) | Traducerea, moderarea și recomandările au plasă de siguranță fără cheie (reguli simple, text fix). Asistentul arată că e indisponibil, iar restul merge. |
| **Docker** | `uvicorn` + `npm run dev` pe același laptop (comenzile din `README.md`), aplicația pe `:5173`. |
| **Laptopul de demo** | Al doilea laptop cu proiectul deja pornit, pe aceeași versiune din `main`. |
| **Un pas din demo se blochează** | Cine prezintă spune „trecem mai departe” și sare la pasul următor; nu depanăm pe scenă. Datele de demo se resetează cu `docker compose down -v`. |
| **Timpul** | Dacă rămânem fără timp, scurtăm pasul 3 la portofel. **Pasul 4 (poarta) nu se sare niciodată.** |

**De pregătit înainte de jurizare (checklist):**
- [ ] `docker compose up --build` cu `DEMO_SEED=1` merge pe laptopul de demo, `/api/health` răspunde
- [ ] `ANTHROPIC_API_KEY`, `GATE_API_KEY` și `DEMO_PASSWORD` în `backend/.env` pe laptopul de demo
- [ ] firmware-ul ESP32 are adresa laptopului și `GATE_API_KEY` (doar local, niciodată în repo), iar numele de pe brățară e identic cu cel al lui Andrei din aplicație
- [ ] telefonul mamei logat pe `/familie`, cu ecranul care nu se stinge
- [ ] `ASSISTANT_DEMO_NOW=2027-07-17T22:30` în `backend/.env` pe laptopul de demo. Fără ea, „Who's playing now?” (pasul 3) folosește data reală, din decembrie, când nu cântă nimeni
- [ ] pasul 2 merge („Vreau concert aici” pentru Cluj la Luna Vâlcu): depinde de #98 (Robert) și #99 (Petru)
- [ ] pornește Docker cu **cel puțin 10 minute** înainte și intră o dată în fiecare cont demo: ecranul „Bun venit” apare doar la conturile create în ultimele 10 minute, o singură dată pe browser
- [ ] înregistrare video a pasului 4 cu montajul real, pentru cazul în care pică tot
- [ ] o repetiție completă cronometrată, cu toți cei 6
- [x] remăsurat tabelul de la §1 pe `main` (12 dec., după #53 și #65); de refăcut doar dacă se schimbă mult pagina de start

# WAVEZ: pitch, demo și plan B

**Deck-ul de prezentare** (cu notele vorbitorului): https://claude.ai/artifact/X2w1t9PBzgCjEp2Bk9nZJR (privat până îl partajează Denis; se rescrie pe povestea WAVEZ).

Owner: Denis. Pitch de **4 minute** + demo live, pe povestea din `docs/WAVEZ.md` și `docs/WAVEZ2.md` (planetele, „găsește-ți oamenii”, Aphelios), construit pe criteriile juriului:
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

**Singura excepție de la „zero terți”:** pagina Hartă încarcă dalele de hartă de la OpenStreetMap (`tile.openstreetmap.org`), cu atribuire. Nu e tracking, sunt imaginile hărții.

---

## 2. Pitch-ul (4 minute)

**Povestea într-o frază:** WAVEZ e galaxia **Talaz**, în care fiecare festival e o planetă. Pe fiecare planetă îți găsești oamenii, chiar și fără semnal, și vorbești cu Aphelios, asistentul care te duce oriunde.

**[0:00 – 0:30] Problema** *(Denis)*
> „La un festival cu zeci de mii de oameni, rețeaua pică exact când ai nevoie de ea. Îți pierzi prietenii, mama lui Andrei nu știe dacă a ajuns cu bine,
> iar organizatorul află că o zonă e prea plină abia când e deja periculoasă. Și relația fanului cu artistul se rezumă tot la un like și un bilet.”

**[0:30 – 0:50] Soluția** *(Denis)*
> „WAVEZ e o galaxie: Talaz. Fiecare festival sau concert mare e o planetă, cu programul, harta și zonele ei. Alegi planeta, iar aplicația se mută pe ea.
> Pe orice planetă îți găsești oamenii, chiar și fără semnal, și vorbești cu Aphelios. Iar la poartă avem un montaj real, cu brățară și barieră laser.”

**[0:50 – 3:20] Demo live** *(scriptul de mai jos, 7 pași)*

**[3:20 – 3:45] Siguranță și cifre** *(Denis)*
> „Locul tău e al tău: împărțirea e oprită până o pornești, păstrăm doar ultimul loc, îl ascundem după 24 de ore, iar organizatorul nu vede pe nimeni.
> Părintele vede locul copilului doar dacă și copilul a pornit împărțirea, iar copilul vede oricând cine îl vede. Un minor nu vede reclame la alcool și nu poate cumpăra bere.
> Și e ușoară: pagina de start se încarcă în 0,8 secunde în loc de 5,4, cu de 24 de ori mai puține date și zero trackere.”

**[3:45 – 4:00] Aplicabilitate și încheiere** *(Denis)*
> „Poarta și punctele de zonă sunt făcute din piese de câțiva lei și vorbesc cu aplicația printr-un singur request. O planetă nouă înseamnă doar date noi:
> orice festival poate intra în Talaz mâine. Mulțumim. Întrebări?”

**Cifra despre minori:** nu spunem „unul din cinci participanți e minor” fără o sursă pe care o putem cita. Fără sursă, spunem „mulți participanți sunt minori”.

**Ce acoperă fiecare criteriu:**

| Criteriu | Unde îl arătăm |
|---|---|
| **Impact 30%** | prietenii găsiți fără semnal (pasul 3), părintele liniștit (pasul 4), organizatorul avertizat înainte de pericol (pasul 7), minorii protejați de reclame și alcool |
| **Funcționalitate 25%** | 7 pași cap-coadă pe aceeași aplicație: planete, abonare, grupuri și radar, poartă reală, Aphelios cu voce și reducere, studio, tablou live |
| **Originalitate 20%** | locul transmis din telefon în telefon prin Bluetooth, fără semnal; poarta care schimbă telefonul mamei sub o secundă și placa de zonă care îi arată locul copilului în câteva secunde; Aphelios, cu voce, care cere reducerea de la server |
| **Aplicabilitate 15%** | o planetă nouă = date noi, nu cod nou; hardware ieftin, un singur request; biletul și harta merg fără semnal; analiza RECON pe o aplicație reală în spatele fiecărei funcții |
| **Prezentare 10%** | o poveste cu personaje (Ioana și Lena, mama lui Andrei), interfața „HUD” cu harta-radar, cifre măsurate, nu promise |

---

## 3. Scriptul demo-ului (7 pași, ~2 min 30 s)

**Înainte:**
- `docker compose up --build` cu `DEMO_SEED=1` (conturile demo: fan, părinte cu copil minor, artist, organizator; parola în `DEMO_PASSWORD`, nu în repo);
- **ecranul mare:** laptopul, browser pe `http://localhost:8080`, zoom 125%, cu sunetul pornit (Aphelios vorbește);
- **telefonul mamei:** logat cu contul de părinte pe `/familie`, oglindit pe ecran sau ținut în cadrul camerei. Dacă nu avem telefon în aceeași rețea: o a doua fereastră a browserului, alături;
- **telefoanele Ioanei și Lenei:** în același grup, cu locația pornită (ecranul cu permisiunile trecut dinainte);
- **montajul lui Petru** (poarta și placa de zonă de la NIBIRU Central Stage) alimentat, pe aceeași rețea cu laptopul, cu brățara lui Andrei la îndemână;
- **planeta de pornire:** aplicația pornește deja pe VALURI, deci butonul „Mergi pe VALURI” nu apare. Robert alege **BRUMAR** înainte de demo și lasă deschisă pagina `/planete`, ca la pasul 1 să se vadă mutarea pe VALURI;
- **coșul Ioanei:** un bilet pus în coș chiar înainte de demo (coșul ține locurile doar un timp), ca la pasul 5 să apară „Pune-o în coș”. Cu coșul gol, butonul e „Copiază”.

| # | Timp | Cine | Ce face | Ce spune |
|---|---|---|---|---|
| 1 | 0:00 | **Robert** | `/planete` (pornit pe BRUMAR): galaxia Talaz → alege planeta VALURI, live; antetul trece pe VALURI. **Cât e pe BRUMAR, nu deschide pagina de start**: titlul și numărătoarea rămân pentru VALURI | „Fiecare festival e o planetă. Alegem VALURI, iar toată aplicația se mută pe ea.” |
| 2 | 0:15 | **Robert** | Contul Ioanei, pe pagina lui Luna Vâlcu: sneak peek blocat → se abonează (simulat) → îl deschide, apar punctele → „Vreau concert aici” pentru Cluj | „Ioana află prima de piesa nouă, iar Clujul tocmai a cerut un concert.” |
| 3 | 0:40 | **Robert** și **Ayan** | `/prieteni`, harta-radar: Lena apasă „Sunt aici” la NIBIRU Central Stage → Ioana o vede în câteva secunde → **tăiem rețeaua** (modul avion): punctul de întâlnire și ultimul loc rămân pe ecran, marcate „ultimul loc cunoscut” | „Fără semnal, telefonul trimite un cod anonim prin Bluetooth. Un alt telefon cu WAVEZ, care are internet, îl duce la server.” |
| 4 | 1:10 | **Petru** și **Denis** | Andrei trece pe la poartă (laser + brățară) → pe telefonul mamei apare „Andrei a intrat în festival” → placa de la NIBIRU Central Stage îi vede brățara → pe cardul lui Andrei: „lângă NIBIRU Central Stage, acum câteva secunde” → Andrei încearcă o bere și e refuzat (**Alex**) | „Mama află pe loc. Vede unde e Andrei doar pentru că și el a pornit împărțirea, iar el vede că ea îl vede. Și un minor nu poate cumpăra alcool.” |
| 5 | 1:45 | **Petru**, apoi **Alex** | Ecranul lui Aphelios, cu voce: mama întreabă „Aphelios, unde e Andrei?” → Aphelios răspunde cu voce și text → Ioana: „Aphelios, îmi dai o reducere?” → *doar dacă Aphelios cere un motiv* (nu o face mereu), Ioana: „Vin cu Lena, e primul nostru festival!” → cardul cu codul (~3 s) → „Pune-o în coș” | „Aphelios te duce oriunde în aplicație. Reducerea o hotărăște serverul, în limitele puse de organizator: Aphelios doar o cere.” |
| 6 | 2:10 | **Petru**, apoi **Robert** | Studioul artistului: harta orașelor (Clujul a urcat), recomandările AI → scrie un mesaj → Ioana îl primește în română, Lena în germană | „Artistul își vede comunitatea și le scrie tuturor, fiecăruia în limba lui.” |
| 7 | 2:25 | **Onete** | Tabloul organizatorului (pornit de la 1:30): avertizarea „În 30 de minute, zona din fața scenei devine periculoasă” | „Organizatorul află cu jumătate de oră înainte. Vede doar cifre, nu oameni. Datele de mulțime sunt simulate, scrie pe ecran.” |

**La pasul 2:** concertele din alte orașe nu se văd în `/calendar` în săptămâna festivalului; dacă le arătăm, le arătăm pe pagina artistului, la „Turneu”. După votul Ioanei pentru Cluj, nimeni nu mai votează la Luna Vâlcu până la pasul 6.

**Între 0:40 și 1:10, după votul pentru Cluj:** Petru deschide sau reîncarcă `/studio` cu contul artistului, în fereastra lui. Votul reface recomandările AI (circa 8 secunde), deci studioul deschis înainte de vot nu ajută.

**Pe la 1:30, în timpul pasului 4:** Onete apasă „Se umple fața scenei” pe `/organizator`, în fereastra lui. Avertizarea apare după 20–55 de secunde și rămâne pe ecran până la pasul 7.

**La pasul 3:** rețeaua o tăiem doar pe telefonul Ioanei (modul avion), nu pe laptop: serverul și restul demo-ului rămân pornite.

**La pasul 4:** notificarea și cardul se schimbă sub o secundă după ce poarta trimite evenimentul (măsurat local: notificarea în ~30 ms, cardul în ~40 ms), pentru că aplicația le primește pe un flux deschis (SSE). Dacă fluxul cade, aplicația revine singură la o cerere la 5 secunde: atunci Denis spune fraza pregătită cât timp se actualizează. **Placa de zonă** e altfel: ea nu trimite notificare, așa că *locul* lui Andrei de pe card apare în până la ~4 secunde (cardul cere locul la 4 s). Sub o secundă spunem doar despre poartă.

**La pasul 5:** vocea merge în Chrome (recunoașterea vorbirii). Microfonul trebuie aprobat dinainte, pe laptopul de demo, ca fereastra browserului să nu apară pe scenă. Dacă sala e prea gălăgioasă, Petru scrie întrebarea: Aphelios răspunde la fel, cu voce.

**Ce depinde de lucruri încă în lucru (12 dec., seara):** planetele (Ayan, Robert), harta-radar și grupurile (Robert, pe serverul de locație al lui Ayan), placa de zonă (Petru), Aphelios cu voce și reducerile (Petru, Alex), ultimul loc pe cardul copilului (Denis, după #127). Un pas care nu e gata la jurizare se scoate din script, iar cei rămași își păstrează ordinea; scriptul vechi de 6 pași (WAVEZ) merge oricând.

---

## 4. Plan B

| Ce pică | Ce facem |
|---|---|
| **Telefoanele sau Bluetooth-ul** (pasul 3) | Brățara și placa lui Petru fac același lucru: placa de la NIBIRU Central Stage vede brățara lui Andrei și trimite zona la server, pe același drum. Dacă nici placa nu merge: simulatorul `/poarta`, „Punct de zonă”. Pe radar, omul apare la fel. |
| **GPS-ul în sală** (pe interior nu prinde) | Pe harta-radar, omul apasă zona și alege „Sunt aici”. Spunem asta deschis: „în sală nu avem GPS, la festival da”. |
| **Aplicația de Android** | Același demo din browser, pe telefon. Bluetooth-ul între telefoane îl arătăm cu placa. |
| **Montajul de la poartă** (WiFi, placă, cititor) | Petru deschide simulatorul `/poarta` și trimite același „Andrei / intrat / Poarta 1”. Pe telefonul mamei se întâmplă exact același lucru. |
| **Vocea lui Aphelios** (browser, microfon, gălăgie) | Petru scrie întrebarea. Aphelios răspunde la fel, în scris și cu voce. |
| **API-ul Claude** (rețea, limită, cheie) | Aphelios răspunde doar la lucruri fixe, iar restul aplicației merge. Traducerea, moderarea și recomandările au plasă de siguranță fără cheie. Sărim partea cu reducerea de la pasul 5. |
| **Wi-Fi-ul sălii** | Aplicația rulează local cu Docker. Montajul și telefoanele trec pe hotspot-ul unui telefon, împreună cu laptopul. |
| **Docker** | `uvicorn` + `npm run dev` pe același laptop (comenzile din `README.md`), aplicația pe `:5173`. |
| **Laptopul de demo** | Al doilea laptop cu proiectul deja pornit, pe aceeași versiune din `main`. |
| **Un pas din demo se blochează** | Cine prezintă spune „trecem mai departe” și sare la pasul următor; nu depanăm pe scenă. Datele de demo se resetează cu `docker compose down -v`. |
| **Timpul** | Scurtăm pasul 6 la harta orașelor, apoi pasul 1. **Pașii 3 și 4 (oamenii găsiți și poarta) nu se sar niciodată.** |

**De pregătit înainte de jurizare (checklist):**
- [ ] `docker compose up --build` cu `DEMO_SEED=1` merge pe laptopul de demo, `/api/health` răspunde
- [ ] `ANTHROPIC_API_KEY`, `GATE_API_KEY` și `DEMO_PASSWORD` în `backend/.env` pe laptopul de demo. Fără cheia Claude pică vocea și reducerea lui Aphelios și mesajul în germană (verificat la repetiția din 12 dec.)
- [ ] `ASSISTANT_DEMO_NOW=2027-07-17T22:30` în `backend/.env`: fără ea, Aphelios folosește data reală, din decembrie, când nu cântă nimeni
- [ ] firmware-ul ESP32 (poarta și placa de zonă) are adresa laptopului și `GATE_API_KEY` (doar local, niciodată în repo), iar numele de pe brățară e identic cu cel al lui Andrei din aplicație
- [ ] Ioana și Lena în același grup, cu punctul de întâlnire pus; Andrei cu locația pornită (altfel mama nu îi vede locul, și așa e corect)
- [ ] pe fiecare telefon de demo, ecranul cu permisiunile trecut și locația aprobată; pe laptop, microfonul aprobat în Chrome
- [ ] telefonul mamei logat pe `/familie`, cu ecranul care nu se stinge
- [ ] Ioana are un bilet în coș, pus chiar înainte de demo (altfel la pasul 5 apare „Copiază” în loc de „Pune-o în coș”). Probat: „Pune-o în coș” aplică codul, totalul scade de la 66 la 57,15 RON
- [ ] Robert lasă `/planete` deschisă pe BRUMAR înainte de pasul 1
- [ ] pornește Docker cu **cel puțin 10 minute** înainte și intră o dată în fiecare cont demo: ecranul „Bun venit” apare doar la conturile create în ultimele 10 minute, o singură dată pe browser
- [ ] înregistrare video a pașilor 3 și 4 cu telefoanele și montajul real, pentru cazul în care pică tot
- [ ] o repetiție completă cronometrată, cu toți cei 6
- [x] repetiția celor 6 pași WAVEZ (12 dec.): toți merg; fără cheie Claude, asistentul și traducerea au mers pe plasa de siguranță
- [x] remăsurat tabelul de la §1 pe `main` (12 dec., după #53 și #65); de refăcut doar dacă se schimbă mult pagina de start

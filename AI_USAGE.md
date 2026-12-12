# Utilizarea AI în proiect

Fișier cerut de regulamentul HACKSTAGE 2026 (Art. 5.2).

Fiecare membru își completează **doar secțiunea lui** (așa evităm conflictele la merge): un rând pe fiecare parte generată sau asistată de AI.

## Unelte folosite

| Unealtă | La ce |
|---|---|
| Claude Code (model Claude Opus 5.5) | analiza nibiru.net, documentația, codul |
| REA (MCP `rea` + skill `reverse-engineer-anything`) | analiza statică a bundle-urilor JS publice |
| Chrome DevTools MCP | observarea request-urilor făcute de browser ca vizitator |
| Claude API (Messages API, `claude-opus-5-5`) | asistentul AI din aplicație, la runtime |

## Reguli respectate

- Niciun cod sursă de pe nibiru.net nu e copiat (Art. 5.2, 8.2). Analiza descrie doar comportamentul.
- Nimic NIBIRU: fără logo, poze, texte sau mărci (Art. 9.1). Datele sunt fictive.
- Checkout-ul e doar simulat, fără plăți reale.

Format pentru rânduri: `| data | fișier sau parte | ce a făcut AI-ul | verificat de om (da/nu) |`

## Ayan

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|
| 2026-12-12 | `docs/RECON.md`, `docs/RECON_PROCESS.md` | Analiza pasivă a nibiru.net (REA, Chrome DevTools) și redactarea raportului | da |
| 2026-12-12 | `docs/rea-evidence-checkout.json` | Export automat al dovezilor REA | n/a |
| 2026-12-12 | `CLAUDE.md`, `docs/team/*.md`, `docs/API_CONTRACT.md` | Împărțirea pe echipă, task-urile și contractul API | da |
| 2026-12-12 | `frontend/src/api/*`, `frontend/src/state/CartContext.tsx`, `frontend/src/App.tsx`, `backend/app/main.py`, fișierele goale de pagini și routere | Scheletul proiectului, ca să putem lucra în paralel | da |
| 2026-12-12 | `frontend/` (scaffold) | Template Vite React TS (`npm create vite`) | n/a |
| 2026-12-12 | `backend/app/data/events.json` | Date fictive generate cu Claude: 12 evenimente, 20 de artiști, bilete pe categorii | da |
| 2026-12-12 | `backend/app/core/*`, `backend/app/routers/{catalog,cart,checkout,tickets}.py`, `backend/app/main.py` | Catalog, motorul de prețuri, coș cu rezervare și conflicte, checkout simulat, bilete QR (Claude Code) | da (testat cap-coadă) |
| 2026-12-12 | `backend/app/core/{store,pricing,services}.py`, `backend/.env.example` | Salvarea stării pe disc, prețuri rotunde, `TICKET_SECRET` (Claude Code) | da (testat, inclusiv repornirea) |
| 2026-12-12 | `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, secțiunea Docker din `CLAUDE.md` | Containerizarea aplicației (Claude Code) | da (testat flux complet prin nginx) |
| 2026-12-12 | `backend/app/core/{db,store,auth,ratelimit}.py`, `backend/app/routers/auth.py`, `docker-compose.yml` | Infrastructura: PostgreSQL (SQLite local), conturi cu cod de confirmare simulat, sesiuni în cookie, limite de request-uri (Claude Code) | da (testat pe SQLite și PostgreSQL) |
| 2026-12-12 | `backend/tests/*`, `.github/workflows/ci.yml` | Teste automate și verificări la fiecare PR (Claude Code) | da (15 teste trec) |
| 2026-12-12 | `frontend/src/state/AuthContext.tsx`, `frontend/src/pages/account/*`, `frontend/src/components/account/*` | Paginile de intrare în cont, cont nou și contul meu (Claude Code) | da (testat în browser) |
| 2026-12-12 | `Dockerfile` (rădăcină), `render.yaml`, `.dockerignore`, `backend/app/main.py` | Configurarea de deploy: un singur container care servește aplicația și API-ul, plus blueprint pentru Render (Claude Code) | da (imaginea testată local cu PostgreSQL) |
| 2026-12-12 | `backend/app/data/events.json`, `docs/API_CONTRACT.md` | Nume și slug-uri noi pentru locații, ca să nu semene cu cele reale (Art. 9.1, issue #30) (Claude Code) | da (toate evenimentele își găsesc locația) |
| 2026-12-12 | `backend/app/core/{services,auth,ratelimit,store}.py`, `backend/app/routers/{tickets,checkout,auth}.py`, `frontend/src/api/client.ts`, `backend/tests/test_security.py` | Fixurile de securitate din issue-urile #24–#27: token pe comandă, biletul îl schimbă doar cumpărătorul, fără preluare de comenzi în modul demo, IP dintr-un singur antet de încredere (Claude Code) | da (11 teste noi, verificat prin Docker și în browser) |
| 2026-12-12 | `frontend/src/pages/account/*`, `frontend/src/components/account/*`, `frontend/index.html`, `frontend/src/api/types.ts` | Paginile de cont pe tema închisă (#32), tag-uri pentru previzualizarea linkului (#37), `BookableSlot.product` (#16) (Claude Code) | da (build, verificat în browser) |
| 2026-12-12 | `backend/app/core/services.py` | Locurile pentru camping, mese și padel se verifică pe fiecare noapte sau slot (prin `check_availability` al lui Onete), nu din stocul global; stocul global nu mai scade pentru ele (Claude Code) | da (testat) |
| 2026-12-12 | `docs/WAVEZ.md`, `docs/API_CONTRACT.md` (partea WAVEZ), `docs/team/*.md`, `CLAUDE.md`, scheletul WAVEZ (`types.ts`, `client.ts`, rute și routere goale) | Claude Code a împărțit direcția WAVEZ pe task-uri pentru toți șase, a scris contractul și scheletul și a potrivit ruta porții cu firmware-ul lui Petru | da (teste și build) |
| 2026-12-12 | `frontend/src/App.tsx`, `frontend/vite.config.ts`, `frontend/index.html` | Paginile încărcate la cerere (`React.lazy`, în afară de Acasă), preload pentru poza din bannerul de pe Acasă (plugin Vite) și textele WAVEZ din `index.html` (Claude Code) | da (`npm run build`, pachetul de start 595 → 371 KB; verificat în browser cu `vite preview`: poza se descarcă o singură dată, paginile se încarcă separat) |
| 2026-12-12 | nucleul WAVEZ: `backend/app/core/{docstore,notifications,family,wallet,points,subscriptions,demo}.py`, `routers/{family,wallet,loyalty}.py`, `db.py` (tabele noi, `migrate`), `auth.py` (roluri, vârstă), paginile de cont | Claude Code a scris modulele, rutele și testele, a potrivit ruta porții cu firmware-ul lui Petru și nucleul cu modulele lui Robert și Petru | da (53 de teste pe SQLite și PostgreSQL, Docker cap-coadă, browser) |
| 2026-12-12 | WAVEZ P2 și P3: `backend/app/core/{presale,resale}.py`, `services.py` (coșul și plata respectă presale-ul, biletul dat copilului, transferul la revânzare), `notifications.py` (flux SSE), `routers/{market,tickets,cart,family}.py`, `demo.py` (bilete și un anunț de demo), `events.json` (un eveniment în presale), `tests/test_market.py`, `frontend/src/api/{types,client}.ts` | Claude Code a scris regulile de presale, revânzarea cu preț plafonat, biletul dat copilului și notificările în timp real, cu testele lor | da (83 de teste; Docker cap-coadă pe PostgreSQL; pagina evenimentului și paginile lui Alex în browser) |

## Robert

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|
| 2026-12-12 | `frontend/src/components/discovery/*` | Componentele de descoperire (EventCard, PriceTag, FeeBreakdown, TicketTierCard, SearchBar, stări), hook-uri cu fallback și date de test fictive | da |
| 2026-12-12 | `frontend/src/pages/discovery/*` | Paginile Acasă, Evenimente, Calendar, Eveniment (cu selectorul de bilete) și Artist | da |
| 2026-12-12 | `frontend/src/pages/discovery/*` | Adaptare la API-ul real al lui Ayan (descriere HTML, calendar, „Urmează”), testat cu Playwright | da |
| 2026-12-12 | `frontend/src/pages/discovery/*`, `components/discovery/*` | Stil de festival (temă închisă la culoare, postere SVG proprii `PosterArt`, bandă de date, carduri pe orizontală, calendar pe zile) | da |
| 2026-12-12 | `frontend/src/pages/discovery/*`, `components/discovery/*` | Trecerea pe tokenii temei și pe componentele UI ale lui Denis, accesibilitate (combobox, ordinea titlurilor), reparații vizuale (#28) | da |
| 2026-12-12 | `components/discovery/PosterArt.tsx`, `motion.css`, `Reveal.tsx`, `pages/discovery/Home.tsx`, `EventDetail.tsx` | Soare nou fără bare, valuri animate, sclipiri pe apă, titlu care urcă, bandă aurie care curge singură, apariție la scroll (toate oprite la prefers-reduced-motion) | da |
| 2026-12-12 | `components/discovery/photos.ts`, `media/` (+ `CREDITS.md`), `EventCard.tsx`, `pages/discovery/Home.tsx`, `EventDetail.tsx` | Redesign „mai puțin template”: fotografii libere de pe Wikimedia Commons (autor și licență în CREDITS.md), line-up ca afiș, countdown, cifre mari, secțiune foto pe toată lățimea, asistent în negru/auriu cu exemplu de conversație, program ca linie de timp | da |
| 2026-12-12 | `components/discovery/SeasonBar.tsx`, `PriceToast.tsx`, `VisitInfo.tsx`, `motion.css`, `TicketTierCard.tsx`, `useCatalog.ts`, `pages/discovery/Home.tsx` | Idei de interacțiune reimplementate de la zero: lumini care curg pe banner, punct „în vânzare acum”, notificare cu creșterea reală de preț (o dată pe sesiune), bara sezonului „Tu ești aici”, prețul în rate (aceeași formulă ca backend-ul), „Cum ajungi” cu Google Maps/Waze și întrebări frecvente din API | da |
| 2026-12-12 | `components/discovery/media/` (beach-party înlocuită, variante 640/800/1280 px), `photos.ts`, `motion.css`, `SeasonBar.tsx`, `TicketTierCard.tsx`, `pages/discovery/Home.tsx`, `EventDetail.tsx`, `Calendar.tsx` | Issue-urile #52 și #53: poză fără nume de DJ real; srcSet și variante mici, fără zoom și lumini pe telefon, loc rezervat pentru countdown (CLS 0), aria-label scos, contrast la badge. Lighthouse mobil Acasă: performanță 65 → 82, accesibilitate 100 | da |
| 2026-12-12 | `backend/app/community/store.py`, `backend/app/routers/community.py`, `backend/app/data/community.json` | WAVEZ P1, backend: hub-ul artistului, urmărire, feed, like, lacăt pe postările în premieră aplicat în backend, calendarul unic (WAVEZ + alte orașe), „Vreau concert aici” cu un vot pe oraș, funcțiile followers/demand/posts pentru Petru; date de pornire fictive | da |
| 2026-12-12 | `pages/discovery/ArtistPage.tsx`, `pages/discovery/Calendar.tsx`, `pages/community/Feed.tsx`, `components/community/*` | WAVEZ P1, frontend: pagina artistului devine hub (Urmărește, postări cu lacăt „Abonează-te ca să-l vezi”, alegerea abonamentului cu plată simulată, numărătoare pentru listening party, turneu, „Vreau concert aici” cu hartă Leaflet și vot), feed-ul /comunitate cu artiști recomandați, calendarul unic cu concertele din alte orașe și filtrul „Doar artiștii mei”; verificat cu Playwright pe desktop și telefon | da |
| 2026-12-12 | `pages/discovery/Home.tsx`, `pages/discovery/ArtistPage.tsx` | Banda „Pentru tine” a lui Denis pe Acasă (#75); hub-ul verificat cu modulele noi ale lui Ayan (abonare reală care deblochează sneak peek-ul, +10 puncte la vot, urmăriri și voturi salvate în baza de date) | da |
| 2026-12-12 | `backend/app/community/{store,moderation}.py`, `routers/community.py`, `components/community/{Comments,Clips,PostComposer,FromYourArtists}.tsx`, `ArtistPage.tsx`, `Home.tsx` | WAVEZ P2: comentarii și clipuri trecute prin moderare (422 cu explicația, textul rămâne în câmp), clip aprobat = +50 de puncte, formularul de postare pentru contul artistului cu „în premieră X ore” și notificare către urmăritori, banda „De la artiștii tăi” pe Acasă; nivelurile de abonament redenumite Fan/Superfan; verificat cu Playwright pe desktop și telefon | da |
| 2026-12-12 | `components/discovery/{PresaleBand.tsx,presale.ts}`, `pages/discovery/EventDetail.tsx` | Banda de presale pe pagina evenimentului (#93): motivul din backend deasupra biletelor, link spre /presale, butonul de coș dezactivat cu motivul lângă el pentru cine nu are acces; verificat cu răspunsuri simulate, pe desktop și telefon | da |
| 2026-12-12 | `backend/app/data/community.json` | #98: cererile pe orașe ale lui Luna Vâlcu aliniate cu studioul (Clujul primul, 1840), iar concertele din turneu mutate în orașe care nu sunt cerute, ca pasul 2 din demo (votul pentru Cluj) să meargă; verificat ca ioana@wavez.demo | da |
| 2026-12-12 | `components/community/{ListeningRoom.tsx,partySynth.ts,Comments.tsx,PostCard.tsx}`, `backend/app/community/store.py`, `data/community.json` | WAVEZ P3: camera de listening party (sala de așteptare cu numărătoare, „Ascultă acum” sincronizat după ora de start, egalizator, lista de piese, chat live moderat, reluare, link direct ?party=); sunet generat în browser cu Web Audio, fără muzică reală; o cameră în buclă pentru demo (Corali); verificat cu două conturi, pe desktop și telefon | da |

## Alex

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|
| 2026-12-12 | `frontend/src/components/checkout/*`, `frontend/src/pages/checkout/CartPage.tsx` | Coșul grupat pe eveniment, cronometrul rezervării cu prelungire, cupon, total defalcat (Claude Code) | da (testat în browser pe API-ul real) |
| 2026-12-12 | `frontend/src/pages/checkout/Checkout.tsx` | Checkout simulat: formular cu validare, card sau rate cu taxa afișată, sumar pe mobil și desktop (Claude Code) | da (testat în browser pe API-ul real) |
| 2026-12-12 | `frontend/src/pages/checkout/{Confirmation,TicketView,MyTickets}.tsx` | Confirmarea cu graficul de rate, biletul tip portofel (QR, mod poartă, personalizare, check-in, partajare, calendar) și biletele mele (Claude Code) | da (testat în browser pe API-ul real) |
| 2026-12-12 | `frontend/src/pages/checkout/{Checkout,MyTickets}.tsx` | Precompletarea checkout-ului din cont și biletele din contul utilizatorului, plus cele de vizitator din browser (Claude Code) | da (testat în browser cu cont nou) |
| 2026-12-12 | `frontend/src/pages/checkout/*`, `frontend/src/components/checkout/*` | Refacerea stilului pe tema închisă a lui Denis: tokeni și componente din `components/ui` (Button, Card, Input, Checkbox, Dialog, QuantityStepper, EmptyState, ErrorState) (Claude Code) | da (testat în browser, desktop și mobil) |
| 2026-12-12 | `frontend/src/pages/checkout/{TicketView,Confirmation}.tsx` | Biletul deschis din link (`can_manage: false`) ascunde check-in-ul și personalizarea, cu explicație; mesaj clar pentru comanda deschisă pe alt dispozitiv (#42) (Claude Code) | da (testat în browser: cumpărător și link primit) |
| 2026-12-12 | `frontend/src/pages/wallet/{WalletPage,Rewards}.tsx`, `frontend/src/components/wallet/*`, `frontend/src/pages/checkout/MyTickets.tsx` | WAVEZ P1: portofelul de festival (sold, alimentare, plata la stand, refuzul pentru minori, returnarea), cardul cu soldul în Biletele mele, puncte și recompense (nivel, recomandare), cu date de probă până apar rutele lui Ayan (Claude Code) | da (testat în browser, inclusiv cont de minor simulat) |
| 2026-12-12 | `frontend/src/components/wallet/{RewardsList.tsx,useChildren.ts}`, `frontend/src/pages/wallet/{Rewards,WalletPage}.tsx` | WAVEZ P2 (7, 10): lista de recompense cu „Ia recompensa” și motivul când nu se poate; selectorul „Pentru cine alimentezi” pentru părinți (Claude Code) | da (testat în browser cu `ioana` și `mama`) |
| 2026-12-12 | `frontend/src/pages/wallet/{Resale,Presale,WalletPage}.tsx`, `frontend/src/components/wallet/{ResaleTicket.tsx,marketDemo.ts}`, `frontend/src/pages/checkout/{TicketView,Checkout,CartPage}.tsx` | WAVEZ P2 (8, 9): revânzarea (anunțuri cu prețul de la casă, „Cumpără”, „Revinde biletul” din pagina biletului, plafonat la prețul de la casă) și presale (stare, motivul accesului, link din erorile 403 din coș și checkout), pe date de probă până apar rutele; fix lățime pe mobil în portofel (Claude Code) | da (testat în browser, desktop și 390 px) |
| 2026-12-12 | `frontend/src/components/wallet/PointsHistory.tsx`, `frontend/src/pages/wallet/Rewards.tsx` | WAVEZ P3 (11): istoricul punctelor, cu filtre după sens (câștigate, cheltuite) și după tip, plus totalul filtrat (Claude Code) | da (testat în browser cu `ioana`, desktop și 390 px) |
| 2026-12-12 | `frontend/src/components/wallet/{useWallet.ts,useChildren.ts,RewardsList.tsx}`, `frontend/src/pages/wallet/{WalletPage,Rewards}.tsx` | Teste de performanță pe paginile mele (bundle, cereri, CLS, 3G simulat); cererile din portofel și puncte pornesc acum în paralel (Claude Code) | da (măsurat înainte și după pe build-ul de producție) |
| 2026-12-12 | `frontend/src/pages/checkout/{CartPage,MyTickets,TicketView}.tsx`, `frontend/src/components/checkout/familyTickets.ts`, `frontend/src/pages/wallet/Presale.tsx`, `frontend/src/components/wallet/ResaleTicket.tsx` | Issue #95 (grupul Transport în coș) și #89 (biletele primite de la familie, presale-ul plin), plus potrivirea anunțului după `ticket_code`; compatibile cu PR-ul #87 înainte de merge (Claude Code) | da (testat pe backend-ul din PR-ul #87: `mama`, `andrei`, `lena`, `ioana`) |

## Petru

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|
| 2026-12-12 | `backend/app/assistant/{agent,tools,stubs}.py`, `backend/app/routers/assistant.py` | Bucla de tool-uri pe Messages API, tool-urile asistentului, date de test fictive și ruta `POST /api/assistant/chat` | da |
| 2026-12-12 | `frontend/src/components/assistant/{AssistantWidget,RichText}.tsx` | Widget-ul de chat: panou, sugestii, butoane de acțiune, stare de încărcare, accesibilitate, mod dezactivat fără cheie | da |
| 2026-12-12 | `backend/app/assistant/{tools,agent}.py`, `backend/app/assistant/README.md` | Legarea tool-urilor de serviciile reale ale lui Ayan (erori, camping pe nopți) și lista de cereri către ceilalți | da (testat pe coșul real) |
| 2026-12-12 | `backend/app/assistant/agent.py` | Limită de timp și rundă finală fără tool-uri, ca răspunsul să încapă în timeout-ul nginx (120s) | da (testat cu client fals) |
| 2026-12-12 | `backend/app/assistant/tools.py` | Erorile din servicii (ex. dată invalidă) ajung la model ca eroare de tool, nu opresc conversația | da |
| 2026-12-12 | `backend/app/assistant/{tools.py,README.md}` | Scoaterea datelor de test (stubs) după livrarea lui Onete; scenariile de demo verificate cu Claude real | da |
| 2026-12-12 | `frontend/src/components/assistant/AssistantWidget.tsx`, `backend/app/assistant/agent.py`, `docs/demo/asistent-pasii-7-8.md` | Widget pe tema de festival (tokenii lui Denis), deschidere din Acasă (`assistant:open`), sugestiile din pitch, prompt care caută și în descrierile locurilor, transcrierea pașilor 7–8 | da (testat cu Claude real) |
| 2026-12-12 | `backend/app/assistant/{tools,agent}.py`, `docs/demo/asistent-pasii-7-8.md` | Ziua săptămânii calculată în Python (câmpuri `*_zi` și calendarul sezonului în prompt), regula de vârstă pentru tot planul (#14, #39), transcrierea refăcută | da (testat cu Claude real) |
| 2026-12-12 | `hardware/CHANGELOG.md`, `hardware/ROADMAP.md`, secțiunea „Hardware FanWave” din `CLAUDE.md` | Scrise cu Claude Code din documentația hardware a lui Petru. `hardware/README.md`, firmware-ul și SQL-ul sunt copiate exact, fără modificări | da |
| 2026-12-12 | `hardware/` (WAVEZ) | Numele WAVEZ în documente și în textele de pe plăci, nota despre backend-ul nostru în locul Supabase, fără festivalul real; scris cu Claude Code | da (sketch-ul ATmega compilat și testat pe PC și pe placă) |
| 2026-12-12 | `frontend/src/pages/gate/*` | Simulatorul de poartă (aceeași cerere ca ESP32, cheia doar în sessionStorage) și „Brățara mea”; scris cu Claude Code | da (`npm run build`) |
| 2026-12-12 | `assistant/agent.py`, `assistant/tools.py`, `routers/assistant.py` | Asistentul răspunde în limba omului (și pornește de la `User.language` pentru omul logat), regulile pentru minori și tool-ul `whats_on`; scris cu Claude Code | da (pytest + Claude real în engleză și germană) |
| 2026-12-12 | `backend/app/studio/*`, `backend/app/ai/*`, `routers/studio.py`, `data/studio_seed.json`, `pages/studio/*`, `components/studio/*` | Studioul artistului: cifre fictive de pornire, recomandări AI cu reguli de rezervă, mesajul tradus în limba fiecărui fan; scris cu Claude Code | da (pytest, build, rutele prin TestClient, Claude real pentru recomandări și traduceri) |
| 2026-12-12 | `hardware/supabase/FanWave_Supabase.sql` | Fix #59: fără citire publică a numelor, insert limitat la formatul plăcii, agregate publice; scris cu Claude Code | da (formatul ESP32 neschimbat) |
| 2026-12-12 | `FanWave_ATmega_Semnale.ino` | Suport pentru buzzer pasiv (`tone()`), după testele pe placă; scris cu Claude Code | da (26 de verificări pe PC, urcat și pornit pe placă) |
| 2026-12-12 | `routers/studio.py`, `components/studio/BroadcastPanel.tsx`, `pages/studio/Studio.tsx`, `.env.example` | Fix #67: studioul doar pentru rolul artist; `STUDIO_DEMO=1` deschide doar citirea; scris cu Claude Code | da (matricea de roluri prin TestClient, pytest) |
| 2026-12-12 | `components/assistant/AssistantWidget.tsx` | Fix #66: butonul și panoul stau deasupra barei de jos de pe telefon (`--bottom-nav-h`); scris cu Claude Code | da (`npm run build`) |
| 2026-12-12 | `assistant/tools.py`, `.env.example` | `ASSISTANT_DEMO_NOW`: „acum” fix în sezon pentru pasul 3 din PITCH; scris cu Claude Code | da (Claude real: „Who's playing now?” → Echo Delta) |
| 2026-12-12 | `assistant/tools.py`, `assistant/agent.py` | Fix #74: tool-ul `crowd_status` (harta live, date simulate) și categoria `water` la `find_places`; scris cu Claude Code | da (Claude real: aglomerație în engleză, apă în română) |
| 2026-12-12 | `pages/studio/Studio.tsx` | Fix #85: h1 ascuns vizual în stările fără studio (fără cont, alt rol, eroare); scris cu Claude Code | da (`npm run build`) |
| 2026-12-12 | `assistant/tools.py`, `assistant/agent.py` | Fix #96: tool-urile `bus_trips` și `list_lodging`, cursele de noapte în ziua următoare; fix #92: contul omului la `add_item` (presale); scris cu Claude Code | da (pytest; Claude real: dus, bilete și întors în coș) |
| 2026-12-12 | `studio/store.py` | Fix #99: cererile pe orașe și recomandările iau voturile reale din `community.store.demand`; seed-ul rămâne rezervă și sursa pentru `votes_last_week`; cache-ul recomandărilor se reface la un vot nou; scris cu Claude Code | da (pytest; vot → +1 în studio) |

## Onete

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|
| 2026-12-12 | `backend/app/data/{places,locations,faq,bookables}.json`, `regulament.md` | Date fictive: 43 de pini, 6 locații, 22 de întrebări, 6 produse, regulamentul | da |
| 2026-12-12 | `backend/app/content/store.py`, `backend/app/routers/{places,content,bookings}.py` | Citirea datelor, disponibilitatea pe nopți și pe ore, rutele API | da |
| 2026-12-12 | `frontend/src/pages/places/*`, `frontend/src/components/places/*` | Harta (Leaflet, OpenStreetMap), pagina locației, rezervările de camping, mese și padel, FAQ și regulament | da |
| 2026-12-12 | `frontend/src/pages/places/*`, `frontend/src/components/places/*` | Trecerea la tema închisă și la componentele lui Denis, pini mai mari pe hartă | da |
| 2026-12-12 | `SlotBooking.tsx`, `PriceLines.tsx`, `content/store.py`, `routers/bookings.py` | Comisioanele defalcate la mese și padel (#44) | da |
| 2026-12-12 | `PlacesMap.tsx`, `Faq.tsx` | Pinii apropiați strânși în grupuri, FAQ fără săritura paginii la încărcare (#54) | da |
| 2026-12-12 | `backend/app/festival/*`, `routers/festival.py`, `zones.json`, `places.json`, `tests/test_festival.py` | WAVEZ: aglomerația simulată, avertizările cu 30 de minute înainte, punctele de apă | da |
| 2026-12-12 | `pages/festival/Organizer.tsx`, `components/festival/*`, `MapPage.tsx`, `PlacesMap.tsx` | WAVEZ: tabloul organizatorului și harta live | da |
| 2026-12-12 | `FestivalMap.tsx`, `FestivalArt.tsx`, `MapPage.tsx`, `places.json` (`map_xy`) | Harta ilustrată a festivalului, desen SVG original (#70) | da |
| 2026-12-12 | `routers/festival.py`, `festival/store.py`, `tests/test_festival.py` | Rutele organizatorului cer rolul, avertizările ajung ca notificări (#78) | da |
| 2026-12-12 | `festival/store.py`, `bookables.json`, `lodging.json`, `Transport.tsx`, `TripCard.tsx`, `LodgingList.tsx`, `Stay.tsx` | WAVEZ P2: autobuzul din Constanța și Mangalia, cazarea verificată | da |
| 2026-12-12 | `route.ts`, `RoutePanel.tsx`, `FestivalMap.tsx`, `FestivalArt.tsx`, `MapPage.tsx` | WAVEZ P3: ruta pe harta festivalului până la cel mai apropiat punct de apă sau de prim ajutor | da |

## Denis

| Data | Fișier sau parte | Ce a făcut AI-ul | Verificat |
|---|---|---|---|
| 2026-12-12 | `brand.ts`, `index.css`, `public/logo.svg`, `favicon.svg` | Claude Code a generat tokenii de culoare (light/dark, contrast AA), tema cu comutator și logo-ul SVG desenat de la zero | `npm run build` trece, culori verificate vizual |
| 2026-12-12 | `components/ui/**` | Claude Code a generat componentele UI (Button, Card, Badge, Input, Select, Checkbox, Tabs, Dialog, Spinner, EmptyState, ErrorState, QuantityStepper, Price, PriceBreakdown) cu ARIA și README de folosire | `npm run build` + `oxlint` trec |
| 2026-12-12 | `components/layout/Layout.tsx` | Claude Code a generat header-ul cu navigare, coș cu număr, CTA, meniu mobil, comutator temă, „Sari la conținut” și footer-ul | `npm run build` + `oxlint` trec |
| 2026-12-12 | `pages/general/About.tsx`, `NotFound.tsx` | Claude Code a generat pagina „Despre proiect” (principiile din RECON §9, echipa, ce e fictiv) și pagina 404 | `npm run build` + `oxlint` trec |
| 2026-12-12 | audit Lighthouse, `README.md`, `docs/PITCH.md` | Claude Code a rulat Lighthouse pe 10 pagini ale noastre și o dată pe pagina publică a originalului, a reparat layout shift-ul, meta description și robots.txt, a scris README-ul, pitch-ul, scriptul demo-ului și planul B | cifrele din PITCH sunt copiate din rapoartele Lighthouse |
| 2026-12-12 | tema închisă (`index.css`, `Layout.tsx`, `components/ui/**`) | Claude Code a trecut tokenii pe tema de festival cerută de Robert (slate-950, auriu, sky), a adăugat fontul Anton găzduit local, header transparent pe Acasă, link spre cont, și a reparat butonul din header pe mobil | `npm run build`, `oxlint`, Lighthouse 100 pe Despre și 404, verificat vizual pe desktop și mobil |
| 2026-12-12 | `public/logo.svg`, lățimea layout-ului | Claude Code a redesenat logo-ul în paleta aurie (soare care apune peste valuri) și a aliniat header-ul, footer-ul și pagina Despre la `max-w-7xl`, ca paginile lui Robert | verificat vizual pe Acasă și Despre |
| 2026-12-12 | `PageErrorBoundary.tsx`, manifest, iconițe, `og-image.png`, deck-ul de pitch | Claude Code a scris protecția la crash din Layout, manifestul și iconițele de aplicație, imaginea de previzualizare (desenată în SVG/HTML și randată), și deck-ul de 7 slide-uri al pitch-ului | `npm run build`, manifestul și iconițele verificate în browser; cifrele din deck copiate din rapoartele Lighthouse |
| 2026-12-12 | meniul de pe telefon (`Layout.tsx`, `index.css`), issue #40 | Claude Code a făcut burgerul animat în X, panoul pe tot ecranul dezvăluit în cerc, linkurile mari care apar pe rând, blocarea scroll-ului și gestionarea focusului | `npm run build`, `oxlint`, testat în browser la 390 px: deschidere, Esc, focus, scroll, `inert` |
| 2026-12-12 | `About.tsx` (credite foto), footer | Claude Code a afișat pe pagina Despre creditele fotografiilor (citite din `CREDITS.md` al lui Robert, cerute de licențele CC BY / CC BY-SA), cu link „Credite foto” în footer și derulare la ancoră | `npm run build`, `oxlint`, verificat în browser |
| 2026-12-12 | căutarea din header (`SearchDialog.tsx`, `Layout.tsx`, `Dialog` size „sheet”), issue #51 | Claude Code a adăugat iconița de căutare pe orice pagină, panoul cu `SearchBar`-ul lui Robert, scurtăturile „/” și Ctrl/⌘+K și închiderea automată la alegerea unui rezultat | `npm run build`, `oxlint`, testat în browser pe desktop și la 390 px |
| 2026-12-12 | WAVEZ P1.1–P1.5: brandul WAVEZ (`brand.ts`, logo, favicon, iconițe, manifest, og-image, README, Despre), meniul pe roluri și bara de jos (`Layout.tsx`), notificările (`notifications.tsx`, `NotificationBell.tsx`, `/notificari`), mesajele scurte (`ui/Toast.tsx`, „Adăugat în coș”), zona părinților (`pages/family/**`, `components/family/**`) | Claude Code a scris componentele după `docs/WAVEZ.md` și contract, cu date de probă cât timp rutele `/family` și `/me/notifications` răspund 404 | `npm run build`, `oxlint`, testat în browser pe desktop și la 390 px, notificările simulate prin interceptarea răspunsului |
| 2026-12-12 | `docs/PITCH.md` pe povestea WAVEZ (P1.6) | Claude Code a rescris pitch-ul, cei 6 pași de demo cu cine vorbește și planul B (simulatorul `/poarta`) după `docs/WAVEZ.md` | recitit de Denis |
| 2026-12-12 | reclamele fictive filtrate pe vârstă (`Sponsors.tsx`, P2.7), focus închis pe fundal chihlimbariu (`index.css`), deck-ul pe WAVEZ | Claude Code a scris componenta și regula (minor sau nelogat: doar `general`), a verificat din tastatură 8 pagini și a rescris slide-urile | `npm run build`, testat în browser cu și fără cont |
| 2026-12-12 | banda „Pentru tine” pe roluri (`RoleBand.tsx`, P2.8) și „Dă un bilet” copilului (`AssignTicketDialog.tsx`, P2.9) | Claude Code a scris componentele după contract (`getFamily`, `getMyOrders`, `assignTicket`) | `npm run build`, testat în browser cu răspunsuri simulate pentru `/family` și `/me/orders` |
| 2026-12-12 | test cap-coadă cu backend-ul real (părinte, copil, cod, brățară, poartă), reparat codul de invitație (`InviteDialog.tsx`), cifrele finale în PITCH și deck | Claude Code a găsit că a doua cerere de cod îl invalida pe primul și a refolosit aceeași cerere; a rulat Lighthouse de 3 ori pe Acasă | `npm run build`, trecere pe la poartă trimisă ca ESP32: cardul și notificarea s-au schimbat în 3,5 s |
| 2026-12-12 | ecranul de bun venit (`Welcome.tsx`, P3.11) și trecerea între pagini (`Layout.tsx`, `index.css`) | Claude Code a scris alegerea limbii (`updateProfile`) și a artiștilor (`followArtist`), afișată o dată, doar la conturile noi | `npm run build`, `oxlint`, testat în browser cu un cont nou: limba salvată, 2 artiști urmăriți, nu mai apare la reîncărcare |
| 2026-12-12 | `/familie` pe datele reale: scoase datele de probă, soldul portofelului pe cardul copilului, fără bun venit pentru conturile demo; `EmptyState` cu nivel de titlu | Claude Code a urmat nota lui Ayan din `docs/team/denis.md` | `npm run build`, `oxlint`, pasul 4 din demo cu `mama@wavez.demo` și simulatorul `/poarta`: cardul și notificarea s-au schimbat imediat |
| 2026-12-12 | notificările pe loc (`notifications.tsx`), issue #90 | Claude Code a legat clopoțelul de fluxul SSE (`watchNotifications`), cu cererea de rezervă la 30 s (5 s dacă fluxul cade) și fără notificări pierdute sau dublate între flux și cerere | `npm run build` peste branch-ul lui Ayan (PR #87); `mama@wavez.demo` + poarta: toast în 24 ms, o singură cerere de rezervă în 15 s |
| 2026-12-12 | `/familie` se schimbă odată cu notificarea (`usePoll.ts`, `ChildCard.tsx`, `Family.tsx`, `notifications.tsx`), `docs/PITCH.md` pe notificările pe loc, verificarea secțiunilor din `AI_USAGE.md` | Claude Code a făcut cardul copilului să-și ceară datele imediat la o notificare `gate` sau `family` și a actualizat pasul 4 din pitch | peste branch-ul lui Ayan (PR #87): poarta → toast în 31 ms, cardul „În afara festivalului” în 39 ms; toate cele 6 secțiuni din `AI_USAGE.md` au rânduri pentru munca de azi |
| 2026-12-12 | `docs/PITCH.md`, issue #100 | Claude Code a adăugat în checklist `ASSISTANT_DEMO_NOW`, încălzirea studioului și pasul 2 (#98, #99), iar în script pornirea avertizării la 1:30 | recitit după issue-ul lui Onete |

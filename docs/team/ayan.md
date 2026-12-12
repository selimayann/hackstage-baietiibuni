# Ayan: core backend (catalog, coș, prețuri, checkout simulat, bilete)

**Partea ta e motorul aplicației.** Toți ceilalți depind de ea, așa că livrează întâi lucrurile care îi deblochează.

**Citește întâi:**
- `docs/RECON.md`, secțiunile 2, 4, 5 (pașii 3–8), 6 (Event, Product, Artist, Happening, Cart, Order, Ticket, InstallmentPlan), 7 și 9;
- `docs/API_CONTRACT.md`, integral. Tu ești owner-ul lui.

**Fișierele tale:** `backend/app/core/**`, `backend/app/routers/{catalog,cart,checkout,tickets}.py`, `backend/app/data/events.json`, `backend/app/main.py`, `frontend/src/api/**`, `frontend/src/state/**`, `frontend/src/App.tsx`, `docs/API_CONTRACT.md`.

## Ce face originalul (din RECON)

**Catalogul.** Datele vin dintr-un backend de comerț (EPS, cel mai probabil Magento) [B] [LIVE]:
- `NibiruEvent(url_key){products}`: evenimentul, cu produsele lui;
- valuri de vânzare: `current_sale_min_price`, `next_sale_min_price`, `next_sale_start`;
- categorii de bilet cu zone și beneficii;
- comisionul de emitere e inclus în preț.

**Coșul.** `CreateEmptyCart`, apoi `AddProductsToCart(WithSelection)`, cu `selection` pentru zi sau loc. Comisioanele de rezervare, de platformă și de rate apar abia în coș [B].

**Checkout-ul.**
- **Cronometru:** 5:00, calculat o singură dată la deschiderea paginii, care pornește chiar și cu coșul gol [LIVE] [B].
- **Plată:** prin redirect (`PlaceRedirectPaymentOrder`, cu `redirectUrl`).
- **Confirmare:** `GetTicketsByOrder` întoarce bilete cu cod de bare, personalizare, check-in și upgrade.

## Ce facem noi mai bine (RECON §9)

- **Prețul total de la început.** `Product.price_total` include toate comisioanele, iar coșul nu adaugă nicio taxă surpriză.
- **Rezervare corectă în coș.** Pornește doar la primul produs adăugat, durează 10 minute și se poate prelungi o dată cu 5 minute.
- **Un singur coș pentru tot.** Bilete, camping, mese și padel (produsele lui Onete din `bookables.json`), cu avertismente de conflict de program.

## WAVEZ 2: task-ul tău nou (12 dec, seara)

**Are prioritate față de tot ce e mai jos, în afară de issue-urile deschise pe numele tău.** Citește întâi `docs/WAVEZ2.md` (ce construim, ordinea, regulile), apoi partea „WAVEZ 2” din `docs/API_CONTRACT.md`. Tipurile și funcțiile din `types.ts` și `client.ts` sunt deja scrise, iar rutele din `App.tsx` sunt înregistrate.

**Tu faci serverul și aplicația de Android.**

1. ✅ **Locația și grupurile** (`app/core/location.py`, `routers/location.py`): acordul, ultimul loc, zona din GPS, grupurile cu cod, punctul de întâlnire, cine pe cine vede.
2. ✅ **Codurile Bluetooth și „am văzut codul X”** (`POST /location/sightings`), plus punctul de zonă al plăcii (`POST /rest/v1/zone_sightings`) și locul marcat de poartă.
3. ✅ **Reducerile** (`app/core/discounts.py`): setările organizatorului, `discounts.grant` pentru Zirka, cuponul personal în coș și la plată.
4. ✅ **Planetele** (`app/core/planets.py`, date în `planets.json`): `GET /planets`, `GET /planets/{slug}`.
5. ✅ **`frontend/src/api/location.ts`:** `startLocationSharing()`, cu GPS și rezerva fără semnal.
6. ✅ **Aplicația de Android** (`mobile/`): aplicația împachetată, locația în fundal, Bluetooth între telefoane și vocea prin punte. APK-ul se construiește (`mobile/README.md`). **Rămâne de încercat pe două telefoane reale.**

## WAVEZ: task-urile tale noi (12 dec)

**Astea au prioritate față de tot ce e mai jos în fișier.** Aplicația devine WAVEZ, locul în care artiștii se întâlnesc cu fanii lor.

**Citește întâi:**
- `docs/WAVEZ.md`: povestea, rolurile, cine ce face și drumul de demo;
- `docs/API_CONTRACT.md`, partea „WAVEZ”: toate; tu o scrii și o ții la zi;
- `frontend/src/api/types.ts` și `client.ts`, partea „WAVEZ”: tipurile și funcțiile sunt deja scrise.

**Reguli:** fă P1 cap-coadă înainte de P2. Banii sunt simulați, numele sunt fictive, iar paginile arată o stare goală cât timp un backend nu e gata (rutele răspund 404).

**Partea ta: nucleul.** Tot ce țin ceilalți în mână vine de la tine, deci ordinea contează.

**Fișierele tale noi:** `backend/app/routers/{family,wallet,loyalty,market}.py` (deja înregistrate), modulele noi din `backend/app/core/`, `backend/app/data/{rewards,wallet_menu,tiers}.json`.

**P1: întâi ce îi deblochează pe ceilalți** (toate gata și pe `main`, cu teste în `backend/tests/test_wavez.py`)
1. **Roluri și vârstă:** coloanele `role`, `artist_slug`, `birth_date`, `language`, `country` în `users`; `is_minor` calculat; `require_role`; `get_user`. Câmpurile noi la înregistrare și în pagina de cont.
2. **`docstore`:** tabelul generic și cele patru funcții. Robert, Onete și Petru își țin datele acolo.
3. **Notificări:** tabelul, `notify`, `notify_role`, `GET /me/notifications`, `POST /me/notifications/read`.
4. **Familia:** invitația cu cod, `join`, `GET /family` cu starea copilului, istoricul, ruperea legăturii.
5. **Poarta lui Petru:** `POST /rest/v1/gate_events` cu `apikey` față de `GATE_API_KEY`, limită de cereri separată, brățările (`/me/wristband`), notificarea părinților, alerta pentru organizatori, `GET /organizer/gate`. Cheia se pune în Render și i se dă lui Petru pe privat, nu în repo.
6. **Conturile demo** (`DEMO_SEED=1`, parola din `DEMO_PASSWORD`): Ioana (fan), mama, Andrei (15 ani, legat de mamă, brățara „Andrei”), un artist legat de un `artist_slug`, un organizator.
7. **Portofelul:** sold, alimentare, meniu, plată cu refuz pentru minori la `adults_only`, returnare.
8. **Abonamente și puncte:** niveluri de abonament pe artist, abonare simulată, `is_subscribed`, `subscribers`; `award`, `GET /me/points`, puncte la intrarea în festival și la comandă.
9. **Teste** pentru fiecare, mai ales: copilul altcuiva nu se vede, minorul nu cumpără alcool, poarta fără cheie e refuzată.

**P2**
10. **Recompense și recomandări:** `GET /rewards`, `redeem`, `referral/claim`. (gata)
11. **Revânzarea,** cu plafonul la prețul plătit, bilet nou pentru cumpărător și banii în portofelul vânzătorului. (gata: `app/core/resale.py`)
12. **Presale:** fereastra pe eveniment, regula de acces, limita pe cont, refuzul în coș. (gata: `app/core/presale.py`)
13. **`POST /tickets/{code}/assign`,** pentru biletul de autobuz al copilului. (gata, plus `GET /me/tickets`)

**P3**
14. Notificări în timp real (SSE), în locul cererii la 5 secunde. (gata în backend și în `client.ts`: `watchNotifications`; clopoțelul e al lui Denis)

## Task-uri, în ordine

1. **Seed `events.json` (fictiv).**
   - ~12 evenimente pe 3–4 locații inventate, ~20 de artiști inventați și happenings;
   - 2–4 categorii de bilet pe eveniment, cu `fees`, `perks`, `zones`, `wave` și rate pe unele.
   - **Gata când:** fișierul se încarcă și se validează la pornire.
2. **Modele și store în memorie** (`core/models.py`, `core/store.py`): modelele Pydantic după `types.ts`. Store-ul încarcă `events.json` și `bookables.json` (al lui Onete; dacă lipsește, îl ignoră).
3. **Catalogul** (`routers/catalog.py` și `core/services.py`): `GET /api/events` (cu filtre), `/api/events/{slug}`, `/api/artists/{slug}`, `/api/search`.
   - **Termen: în prima oră.** Robert, Alex și Petru așteaptă după el.
   - **Anunță echipa** când e pe `main`.
4. **Motorul de prețuri** (`core/pricing.py`): `price_total` pe produs, totalurile coșului (comisioane pe tip, reducere din cupon, taxa de rate) și cupoane fictive (`VARA10`, `GRUP15`).
5. **Coșul** (`routers/cart.py`): toate rutele din contract, plus:
   - rezervarea (`hold_expires_at`, `extend`, golire la expirare);
   - stocul;
   - `warnings`, pentru conflicte de oră între produse cu `selection.time` sau evenimente care se suprapun.
6. **Checkout-ul simulat** (`routers/checkout.py`): validează contactul și `accept_terms`, creează `Order` (număr de forma `VAL-2027-000123`), scade stocul, generează biletele și graficul de rate pentru `mock_installments`.
   - **Fără procesatori reali.**
7. **Biletele** (`routers/tickets.py`): `qr_payload` semnat cu HMAC (secret din `.env`), personalizare cu termen limită și check-in care schimbă statusul.
8. **Testarea** fluxului complet cu `curl` sau `/docs`: eveniment → coș → checkout → bilete. Repară ce găsesc Robert și Alex la integrare.

## Pentru demo

Arată defalcarea prețului de la început și coșul combinat (bilet, masă și camping) cu avertismentul de conflict de program.

## Infrastructura (adăugată pe parcurs)

9. **Docker:** `docker compose up --build` pornește baza de date, backend-ul și frontend-ul (nginx).
10. **Baza de date** (`core/db.py`, `core/store.py`): PostgreSQL în Docker, SQLite local. Ține conturile, sesiunile, coșurile, comenzile, biletele și stocul. Catalogul rămâne în JSON.
11. **Conturi** (`core/auth.py`, `routers/auth.py`): înregistrare cu cod de confirmare simulat, login cu parolă, sesiune în cookie `HttpOnly`, profil, „comenzile mele”. Comanda ca vizitator rămâne posibilă (în original, contul e opțional la checkout: RECON §4, „Cont”).
12. **Limite de request-uri** (`core/ratelimit.py`): login, coduri și asistentul AI.
13. **Teste și CI** (`backend/tests/`, `.github/workflows/ci.yml`).
14. **Paginile de cont** (`frontend/src/pages/account/`): `/autentificare`, `/inregistrare`, `/cont`.

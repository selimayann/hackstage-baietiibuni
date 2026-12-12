# Contractul API (sursa de adevăr pentru toată echipa)

**Owner: Ayan.** Orice schimbare de formă trece prin Ayan.
- Pe frontend, contractul e oglindit în `frontend/src/api/types.ts` (tipurile) și `frontend/src/api/client.ts` (funcțiile).
- Pe backend, Ayan implementează modelele în `backend/app/core/`.
- Dacă ai nevoie de un câmp nou: îl ceri lui Ayan, el actualizează contractul, faceți merge, apoi îl folosești.

## Convenții

- Toate rutele sunt sub `/api`. Frontend-ul rulează pe `:5173` și trimite `/api` prin proxy la backend, pe `:8000`.
- Prețurile sunt în RON, ca `number` cu 2 zecimale.
- Datele sunt ISO 8601 cu fus orar (`2027-07-14T20:00:00+03:00`).
- Slug-urile sunt în kebab-case. Fiecare produs care se poate cumpăra are un `sku` unic.
- Erorile au forma `{"detail": "mesaj pentru om, în română"}`. Statusuri:
  - 400: date greșite;
  - 403: nu ești cumpărătorul (personalizare sau check-in pe biletul altcuiva);
  - 404: nu există, sau e o comandă la care nu ai acces;
  - 409: conflict, de exemplu stoc epuizat, rezervare deja prelungită sau bilet deja scanat;
  - 401: trebuie să fii logat (rutele `/api/me/*` și cele de profil), sau email/parolă greșite la login;
  - 429: prea multe cereri într-un timp scurt (login, coduri, asistent). Are antetul `Retry-After`, în secunde. Arată mesajul din `detail`;
  - 422: validarea câmpurilor. Are în plus `errors[]` cu `loc` și `msg`, util pentru marcarea câmpului greșit într-un formular.
- **Toate datele sunt fictive.** Fără nume, texte, poze sau mărci NIBIRU (Art. 9.1).

## Prețurile: diferențiatorul nostru

Comisioanele se văd **de la început**, pe fiecare produs, nu abia în coș.
- `Product.base_price`: prețul fără comisioane.
- `Product.fees[]`: comisioanele, fiecare cu `type` (`issuing`, `booking` sau `platform`), `label` și `amount`.
- `Product.price_total = base_price + sum(fees)`: exact ce plătești pe bucată.
- Coșul adună tot și nu adaugă nicio taxă surpriză. Singura excepție e taxa de rate, afișată din momentul în care alegi ratele.

## Endpoint-uri

### Catalog (Ayan)

| Metodă | Rută | Răspuns |
|---|---|---|
| GET | `/api/events?q=&from=&to=&location=&tag=` | `EventSummary[]` |
| GET | `/api/events/{slug}` | `EventDetail` (cu `products`, `artists`, `happenings`) |
| GET | `/api/artists/{slug}` | `Artist` și `events: EventSummary[]` |
| GET | `/api/search?q=` | `{events: EventSummary[], artists: Artist[], places: Place[]}` |

### Coș (Ayan)

| Metodă | Rută | Corp | Răspuns |
|---|---|---|---|
| POST | `/api/cart` | – | `Cart` (gol) |
| GET | `/api/cart/{cart_id}` | – | `Cart` |
| POST | `/api/cart/{cart_id}/items` | `{sku, qty, selection?}` | `Cart` |
| PATCH | `/api/cart/{cart_id}/items/{uid}` | `{qty}` | `Cart` |
| DELETE | `/api/cart/{cart_id}/items/{uid}` | – | `Cart` |
| POST | `/api/cart/{cart_id}/coupon` | `{code}` | `Cart` (sau 400) |
| DELETE | `/api/cart/{cart_id}/coupon` | – | `Cart` |
| POST | `/api/cart/{cart_id}/extend` | – | `Cart` (prelungește rezervarea o singură dată) |

**Rezervarea din coș (hold):**
- pornește când intră primul produs, cu `hold_expires_at` = acum + 10 minute;
- se poate prelungi o singură dată, cu încă 5 minute (`can_extend`);
- când expiră, coșul se golește și apare un mesaj în `warnings`.

Spre deosebire de original, cronometrul nu pornește cu coșul gol.

**`selection`** spune ce zi sau ce interval ai ales:
- bilet de o zi: `{"day": "2027-07-14"}`
- camping: `{"from": "2027-07-14", "to": "2027-07-17", "guests": "2"}`
- masă sau padel: `{"date": "2027-07-14", "time": "21:00"}`

**`Cart.warnings`** conține avertismente pentru om:
- conflicte de program („…se suprapune cu…”);
- rezervare expirată;
- cupon scos pentru că nu se mai aplică.

**`Cart.installment_options`** listează opțiunile de rate, fiecare cu `{count, installment_fee, grand_total, per_installment}`.
- Lista e goală dacă vreun produs din coș nu permite rate. De exemplu, biletul de o zi nu permite, abonamentele și Golden Circle da.
- Frontend-ul arată taxa de rate imediat ce omul alege numărul de rate.

**Cupoane demo:**
- `VARA10`: 10% din prețul de bază;
- `GRUP15`: 15%, de la 4 bilete în sus.

**Implementat de Ayan:**
- **Comisioane:** emiterea e 6% din prețul de bază, rotunjit la leu, iar platforma e 3 RON fix pe bucată. Prețurile finale ies rotunde (de exemplu 149 + 9 + 3 = 161 RON). Taxa de rate e și ea rotunjită la leu.
- **Limite:** maximum 20 de bucăți pe linie.
- **Stocul** e verificat la adăugare și din nou la checkout.

### Checkout mock și bilete (Ayan)

| Metodă | Rută | Corp | Răspuns |
|---|---|---|---|
| POST | `/api/checkout/{cart_id}` | `CheckoutRequest` | `Order` (`status: "paid"`, plată simulată) |
| GET | `/api/orders/{number}` | – | `Order` cu `tickets[]`. Doar pentru cumpărător, altfel 404 |
| GET | `/api/tickets/{code}` | – | `Ticket`. `can_manage` spune dacă ești cumpărătorul |
| POST | `/api/tickets/{code}/personalize` | `{holder_name}` | `Ticket`. Doar pentru cumpărător, altfel 403 |
| POST | `/api/tickets/{code}/checkin` | – | `Ticket` (`status: "checked_in"`). Doar pentru cumpărător, altfel 403 |
| POST | `/api/me/orders/claim` | `{number, token}` | `Order`. Leagă de contul logat o comandă de vizitator |

Checkout-ul **nu procesează plăți**. `payment_method` poate fi:
- `mock_card`: plată simulată, comanda e marcată imediat ca plătită;
- `mock_installments`: aceeași plată simulată, plus `installments_count` (una dintre valorile `count` din `Cart.installment_options`). Din el se generează graficul de rate, cu prima rată azi și următoarele la câte 30 de zile.

**După checkout:**
- coșul e șters (`GET /api/cart/{id}` dă 404), deci frontend-ul trebuie să apeleze `replaceCart(null)`;
- comenzile, biletele, stocul și coșurile se salvează în baza de date (PostgreSQL în Docker, SQLite local), deci rămân și după repornirea serverului. Ca să resetezi datele de demo: `docker compose down -v`, sau oprește serverul și șterge `backend/.state/valuri.db`;
- dacă omul e logat la checkout, comanda se leagă de contul lui. Comanda ca vizitator rămâne posibilă;
- numărul comenzii are forma `VAL-2027-000101`.

**Cine are acces la o comandă și la biletele ei:**
- **Numerele de comandă sunt la rând**, deci nu țin loc de secret. La checkout, comanda primește un token aleator (`Order.access_token`).
- **Cumpărătorul** e cel care trimite tokenul în antetul `X-Order-Token`, sau contul logat de care e legată comanda.
- **Frontend-ul nu are nimic de făcut:** `client.ts` ține minte tokenurile comenzilor făcute din browser și le trimite singur la `getOrder`, `getTicket`, `personalizeTicket` și `checkinTicket`.
- **Biletul se vede cu codul lui** (codul e secretul din linkul de partajare), dar îl schimbă doar cumpărătorul. Cine a primit doar linkul are `can_manage: false` și `can_personalize: false`.
- **Check-in-ul la poartă** îl face personalul: același `POST .../checkin`, cu `{qr_payload}` în corp și cheia în antetul `X-Staff-Key` (`STAFF_KEY` din `.env`; fără ea, e dezactivat). Semnătura QR-ului e verificată.
- **După login**, `AuthContext` leagă singur de cont comenzile făcute ca vizitator din același browser (`/api/me/orders/claim`).

**Biletele:**
- se generează câte unul pe bucată, inclusiv pentru camping, mese și padel (ca voucher);
- `qr_payload` are forma `VALURI1.<cod>.<semnătură HMAC>`;
- personalizarea e permisă doar pentru bilete și abonamente, până cu 24 de ore înainte de eveniment;
- check-in-ul se face o singură dată (al doilea dă 409).

### Conturi (Ayan)

| Metodă | Rută | Corp | Răspuns |
|---|---|---|---|
| POST | `/api/auth/register` | `RegisterRequest` | `AuthResult` cu `needs_verification: true` |
| POST | `/api/auth/verify` | `{email, code}` | `AuthResult` cu `user`; pornește sesiunea |
| POST | `/api/auth/resend` | `{email}` | `AuthResult` (cod nou; cel mult o dată la 30 de secunde) |
| POST | `/api/auth/login` | `{email, password}` | `AuthResult`: cu `user` dacă a intrat, sau `needs_verification: true` dacă emailul nu e confirmat |
| POST | `/api/auth/logout` | – | `{ok: true}` |
| GET | `/api/auth/me` | – | `{user: User \| null}` (200 și pentru vizitator) |
| PATCH | `/api/auth/me` | `{first_name, last_name, phone?}` | `User` |
| POST | `/api/auth/password` | `{current_password, new_password}` | `{ok: true}` |
| GET | `/api/me/orders` | – | `Order[]`, cele mai noi primele, cu `tickets[]`. 401 fără cont |

**Cum merge:**
- **Sesiunea** e un cookie `HttpOnly` pus de backend. Frontend-ul nu ține niciun token și nu pune nimic în `localStorage`. Folosește `useAuth()` din `src/state/AuthContext.tsx`.
- **Codul de confirmare e SIMULAT.** Nu trimitem emailuri. Cu `OTP_DEMO=1` (pornit explicit; e pus în `docker-compose.yml`, `render.yaml` și `.env.example`), codul din 6 cifre vine în răspuns, în `demo_code`, și pagina îl arată marcat clar ca demo. Fără el, codul apare doar în logul serverului. E valabil 10 minute și are cel mult 5 încercări.
- **Parola:** cel puțin 8 caractere, cu o literă și o cifră. În bază stă doar hash-ul ei (scrypt cu sare).
- **Comenzile de vizitator** se leagă de cont cu tokenul lor, nu după email. În modul demo codul e pe ecran, deci emailul nu e dovedit: altfel oricine și-ar face cont cu emailul altcuiva și i-ar lua comenzile. Legarea automată după email merge doar cu `OTP_DEMO` oprit.
- **Limite pe IP:** 10 login-uri pe minut, 5 înregistrări, 10 verificări de cod, 15 mesaje către asistent. Peste limită vine 429. IP-ul se ia dintr-un singur antet, cel suprascris de proxy-ul nostru (`TRUSTED_IP_HEADER`: `x-real-ip` în Docker, `cf-connecting-ip` pe Render), deci nu se poate falsifica din client.

**Pentru ceilalți:**
- **Alex:** dacă `useAuth().user` există, precompletează contactul din checkout cu datele lui, iar în „Biletele mele” ia comenzile din `getMyOrders()`. Pentru vizitatori rămâne varianta cu numerele de comandă din browser.
- **Denis:** în header, arată „Contul meu” (`/cont`) dacă `useAuth().user` există, altfel „Intră în cont” (`/autentificare`).
- **Paginile** `/autentificare`, `/inregistrare` și `/cont` sunt făcute de Ayan (`src/pages/account/`).

### Locuri, hartă, FAQ și rezervări (Onete)

| Metodă | Rută | Răspuns |
|---|---|---|
| GET | `/api/places?category=` | `Place[]` (pinii de pe hartă) |
| GET | `/api/locations` | `Location[]` |
| GET | `/api/locations/{slug}` | `Location` și `events: EventSummary[]` |
| GET | `/api/faq` | `FaqItem[]` |
| GET | `/api/regulament` | `{markdown: string}` (regulament fictiv) |
| GET | `/api/camping/availability?from=&to=&guests=` | `CampingOption[]` |
| GET | `/api/tables/availability?date=` | `BookableSlot[]` |
| GET | `/api/padel/availability?date=` | `BookableSlot[]` |

**`BookableSlot.product`** (opțional): produsul întreg, în forma `Product`, cu nume, preț de bază și comisioane. Îl completează Onete, ca pagina să arate defalcarea prețului și la mese și padel, ca la camping.

**Slug-urile locațiilor folosite în `events.json`** (Onete folosește aceleași în `locations.json`):

| Slug | Nume |
|---|---|
| `scena-dunelor` | Scena Dunelor |
| `faleza-valurilor` | Faleza Valurilor |
| `curtea-cu-nuci` | Curtea cu Nuci |
| `scena-plajei` | Scena Plajei |

**Formatul `bookables.json`** pe care îl citește store-ul lui Ayan: o listă de produse sau `{"products": [...]}`. Câmpurile:
- obligatorii: `sku`, `name`, `kind` (`camping`, `table` sau `padel`), `base_price`, `stock`, `needs_selection`;
- `needs_selection`: `range` pentru camping (prețul se înmulțește cu numărul de nopți), `slot` pentru mese și padel;
- opționale: `fees` (altfel se aplică politica standard), `duration_minutes` pentru sloturi (implicit 120, folosit la conflicte de program), `perks`, `description`.

Camping-ul, mesele și padel-ul sunt `Product` normale, cu `sku`, definite în `backend/app/data/bookables.json`. Le adaugi în coș prin `POST /api/cart/{id}/items`, cu `selection`. Catalogul lui Ayan încarcă și acest fișier, așa că coșul le cunoaște prețul.

### Asistent AI (Petru)

| Metodă | Rută | Corp | Răspuns |
|---|---|---|---|
| POST | `/api/assistant/chat` | `{messages: ChatMessage[], cart_id?: string}` | `ChatResponse` |

`ChatResponse.actions` sunt acțiuni pe care frontend-ul le execută după ce omul confirmă:
- `add_to_cart`
- `open_event`
- `show_place`

Dacă primește `cart_id`, asistentul poate adăuga direct în coș și întoarce `cart` actualizat.

## WAVEZ (extinderea din 12 dec)

Povestea, rolurile și prioritățile sunt în `docs/WAVEZ.md`. Aici e doar contractul. Forma exactă a fiecărui obiect e în `frontend/src/api/types.ts`, partea „WAVEZ”; funcțiile gata scrise sunt în `frontend/src/api/client.ts`.

**Reguli comune**
- **Cont:** tot ce e sub `/me`, `/family`, `/wallet`, `/studio`, `/organizer` și orice `POST` / `DELETE` cere cont (401 fără). Rutele marcate „public” merg și fără cont; cu cont, răspunsul ține seama de om (`following`, `locked`, `eligible`, `voted`).
- **Roluri:** `User.role` e `fan` (implicit), `artist` sau `organizer`. `/studio/*` cere `artist`, `/organizer/*` cere `organizer` (403 altfel).
- **Minori:** `User.is_minor` rezultă din data nașterii. Fără dată a nașterii, contul e tratat ca adult.
- **Bani simulați:** portofel, abonamente, revânzare. Nicio rută nu primește date de card.
- **Rutele care nu sunt gata** răspund 404. Paginile arată o stare goală, nu o eroare.

**Ce e gata în nucleu (Ayan, 12 dec):** roluri și profil; familie, brățară, poartă și notificări; portofel; puncte, recompense, coduri de recomandare și abonamente; presale, revânzare, biletul dat copilului și notificările în timp real. Nu mai e nimic de așteptat din nucleu.

### Roluri și profil (Ayan)

| Metodă | Rută | Ce face |
|---|---|---|
| POST | `/auth/register` | Primește în plus, opțional, `birth_date`, `language`, `country`. |
| PATCH | `/auth/me` | Primește în plus `language`, `country`, `birth_date`. |
| GET | `/auth/me` | `User` are acum `role`, `artist_slug`, `is_minor`, `language`, `country`, `birth_date`. |

- **Data nașterii se pune o singură dată** (la înregistrare sau din cont). După aceea, `PATCH` cu altă dată răspunde 400: altfel un minor ar deveni „adult” din două clickuri.
- **Conturile demo** (`…@wavez.demo`: `ioana`, `mama`, `andrei`, `lena`, `artist`, `organizator`) apar cu `DEMO_SEED=1` și cu parola din `DEMO_PASSWORD`. `andrei` are 15 ani și e legat de `mama`; `artist` administrează `luna-valcu`; `lena` are limba `de` și e abonată la `luna-valcu`.

Rolurile `artist` și `organizer` nu se pot alege la înregistrare. Le au doar conturile demo (`DEMO_SEED=1`).

### Familie, brățară, poartă și notificări (Ayan)

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/family` | `FamilyMember[]`: copiii mei (cu `inside`, `last_event` și `wallet_balance`), apoi părinții mei (doar numele). |
| POST | `/family/invite` | Părintele primește un `FamilyInvite` (cod de 6 caractere, valabil 30 de minute). 403 pentru un cont de minor. |
| POST | `/family/join` `{code}` | Copilul introduce codul. Legătura se face doar așa, cu acordul amândurora. |
| DELETE | `/family/{user_id}` | Rupe legătura. O poate face oricare dintre cei doi. |
| GET | `/family/{child_id}/events` | `GateEvent[]`, cele mai noi primele. Doar pentru părintele legat (403 altfel). |
| GET | `/me/wristband` | `Wristband` sau `null`. |
| POST | `/me/wristband` `{display_name}` | Leagă numele de pe brățară de cont. 409 dacă numele e luat. `ble_id` îl alege serverul (de la 10 în sus; 1–9 sunt ale numelor din firmware). |
| GET | `/me/notifications` | `AppNotification[]`, cele mai noi primele (cel mult 50). |
| POST | `/me/notifications/read` `{ids?}` | Le marchează citite. Fără `ids`: pe toate. |
| GET | `/me/notifications/stream` | Notificările noi, pe loc (SSE). Trimite `ready` `{unread}` la conectare, apoi câte un `notification` `{unread, notification}`. Cel mult 4 fluxuri pe cont (429). În client: `watchNotifications(onNew, onDown)`. |
| GET | `/organizer/gate` | `GateOverview`: câți sunt înăuntru, ultimele evenimente, trecerile fără scanare. Numele fanilor vin mascate (`A***`): organizatorul vede cifre și alerte, nu persoane. |
| POST | `/tickets/{code}/assign` `{user_id}` | Cumpărătorul dă biletul unui copil legat de contul lui. Biletul ia numele copilului (`holder_name`) și `assigned_to`; copilul e anunțat. Cu `user_id: null` îl ia înapoi. 403 dacă nu e copilul lui, 409 dacă biletul e la revânzare. |
| GET | `/me/tickets` | `Ticket[]` primite de la un părinte, cu QR și `can_manage: false`. Biletele cumpărate de cont rămân în `/me/orders`. |

**Poarta (ruta apelată de ESP32).** Formatul e fix în firmware, deci nu se schimbă fără Petru. Sursa de adevăr: `hardware/README.md`, secțiunea 7.1.

```
POST /rest/v1/gate_events            (atenție: NU e sub /api)
apikey: <GATE_API_KEY>
Content-Type: application/json

{"fan_name": "Andrei", "event": "intrat", "gate": "Poarta 1"}
```
- `event` ∈ `intrat`, `iesit`, `trecere_fara_scanare` (atunci `fan_name` e `necunoscut`).
- Răspuns: **201 fără corp**. 401 dacă cheia lipsește sau e greșită. Ruta e oprită (404) când `GATE_API_KEY` e gol. Poate doar să adauge, nu să citească.
- Serverul caută contul după `fan_name` în brățări (fără diferență de majuscule). Un nume necunoscut se salvează, fără notificare.
- `intrat` / `iesit`: fiecare părinte legat primește notificarea „Andrei a intrat în festival” (`kind: gate`, corpul „Poarta 1 · 18:42”, linkul `/familie`). Prima intrare din zi dă și 100 de puncte.
- Limită: 120 de cereri pe minut de pe același IP.
- `trecere_fara_scanare`: primesc notificare conturile cu rol `organizer`.
- Aplicația **nu folosește Supabase**. Backend-ul nostru răspunde pe aceeași rută, ca firmware-ul să rămână neschimbat: în `.ino`, `SUPABASE_URL` devine adresa site-ului, iar `SUPABASE_KEY` devine `GATE_API_KEY`.

**Notificările** sunt doar în aplicație. Pagina le cere din nou la 5 secunde cât timp fila e vizibilă. `kind` ∈ `gate`, `family`, `community`, `wallet`, `presale`, `resale`, `points`, `safety`, `system`.

### Portofelul de festival (Ayan; paginile: Alex)

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/wallet` | `Wallet`: sold, `can_buy_alcohol`, tranzacții. |
| POST | `/wallet/topup` `{amount, for_user_id?}` | Alimentare simulată, între 10 și 1000 lei (soldul nu trece de 5000). Cu `for_user_id`, părintele alimentează portofelul copilului. Întoarce mereu portofelul TĂU; soldul copilului se vede în `GET /family`. |
| GET | `/wallet/menu` | public. `WalletMenuItem[]`: ce se poate cumpăra la standuri. |
| POST | `/wallet/pay` `{sku, qty}` | Plată din sold. 409 dacă nu ajung banii. **403 dacă produsul e `adults_only` și contul e de minor.** |
| POST | `/wallet/refund` | Întoarce soldul rămas „pe card” (simulat) și îl aduce la zero. |

### Puncte, recompense și abonamente (Ayan; paginile: Alex și Robert)

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/me/points` | `PointsSummary`: sold, nivel, codul de recomandare, istoric. |
| GET | `/rewards` | public. `Reward[]`. |
| POST | `/rewards/{id}/redeem` | Cheltuie puncte. 409 dacă nu ajung sau stocul e zero; 403 dacă e doar pentru abonați. |
| POST | `/referral/claim` `{code}` | Codul unui prieten: amândoi primesc puncte. O singură dată pe cont. |
| GET | `/artists/{slug}/tiers` | public. `SubscriptionTier[]`, aceleași ca în hub-ul artistului (vin din `app/community`). Un artist fără hub nu are niveluri, deci nici abonamente. |
| POST | `/artists/{slug}/subscribe` `{tier_id}` | Abonare cu plată simulată. Întoarce `Subscription`. Prima abonare la un artist dă 200 de puncte. |
| DELETE | `/artists/{slug}/subscribe` | Renunță la abonament. |
| GET | `/me/subscriptions` | `Subscription[]`. |

**Cum se câștigă puncte:** intrare la festival (`intrat` la poartă) 100, prieten adus 150, clip aprobat 50, abonare 200, vot „Vreau concert aici” 10, comandă plătită 1 punct la 10 lei. **Niveluri:** Val (0), Maree (500), Furtună (1500).

### Presale și revânzare (Ayan; paginile: Alex)

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/presales` | public. `Presale[]` pentru evenimentele cu presale care n-au trecut. `eligible`, `reason` și `bought` țin cont de contul logat. |
| GET | `/events/{slug}/presale` | public. `Presale` sau 404 dacă evenimentul nu are presale. |
| GET | `/resale?event=` | public. `ResaleListing[]` active, cele mai ieftine primele. |
| GET | `/me/resale` | Anunțurile contului, cu tot cu cele vândute sau retrase. Doar aici apare `ticket_code`. |
| POST | `/resale` `{ticket_code, price}` | Pune biletul la revânzare. 422 dacă `price` trece de cât s-a plătit pe bilet (`max_price`) sau e sub 1 leu. 403 dacă nu ești cumpărătorul. 409 dacă biletul nu e `valid`, e deja la revânzare, e dat unui copil sau evenimentul a început. |
| DELETE | `/resale/{id}` | Retrage anunțul. Doar vânzătorul. |
| POST | `/resale/{id}/buy` | Plată simulată. Biletul vechi e anulat, cumpărătorul primește unul nou (întoarce `Order`), iar banii ajung în portofelul vânzătorului, care e anunțat. 409 dacă s-a vândut deja sau e anunțul tău. |

**Presale, împotriva boților.** Evenimentul are în `events.json` cheia `presale` (`starts_at`, `public_sale_at`, `max_per_account`). Starea e `upcoming`, `presale` sau `public`.
- **Cine cumpără în presale:** contul abonat la un artist din program sau cu cel puțin nivelul Maree. Contul înseamnă email confirmat.
- **Limita:** cel mult `max_per_account` bilete pe cont la eveniment. Un bilet revândut rămâne numărat.
- **Unde se aplică:** la adăugarea în coș, la schimbarea cantității și încă o dată la plată. Refuzul e 403, cu motivul în `detail`.
- **Evenimentul de demo:** `luna-valcu-lansare-14-aug`, în presale între 1 și 20 decembrie 2026.

**Revânzare, fără speculă.** Plafonul e cât a plătit vânzătorul pe bilet, cu taxe și minus cupon. Un bilet luat din revânzare are ca plafon prețul cu care a fost luat. Se revând doar biletele de intrare (nu camping, mese sau padel). Cumpărarea din revânzare nu dă puncte.

### Comunitate (Robert)

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/artists/{slug}/hub` | public. `ArtistHub`: artistul, urmăritori, postări, turneu, cererea pe orașe, nivelurile de abonament. |
| POST / DELETE | `/artists/{slug}/follow` | Urmărește / nu mai urmări. Întoarce `{following, followers}`. |
| GET | `/feed` | `Post[]` de la artiștii urmăriți, cele mai noi primele. |
| GET | `/posts/{id}` | public. `Post`. |
| POST | `/posts/{id}/like` | Like sau anulare. Întoarce `Post`. |
| GET | `/posts/{id}/comments` | public. `Comment[]`. |
| POST | `/posts/{id}/comments` `{body}` | Trece prin moderarea AI. **422 cu explicația în `detail` dacă mesajul e oprit.** |
| POST | `/artists/{slug}/posts` | Doar contul artistului. `early_access_hours` îl ține în premieră pentru abonați. |
| GET | `/clips?artist=` | public. Doar clipurile aprobate. |
| POST | `/clips` `{artist_slug, event_slug?, title, url}` | Doar un link (nu urcăm fișiere). Trece prin moderare; aprobat dă puncte. |
| GET | `/tour?artist=&from=&to=` | public. `TourDate[]`: concertele de pe WAVEZ și cele din alte orașe, într-o singură listă. |
| GET | `/artists/{slug}/demand` | public. `CityDemand[]`. |
| POST | `/artists/{slug}/demand` `{city}` | „Vreau concert aici”. Un vot pe oraș și pe cont. |

**Listening party:** postările `listening_party` au `starts_at` și `tracks` (`{title, duration_s}[]`, în ordine), pe care camera le cântă sincron de la `starts_at`. La celelalte tipuri `tracks` e `null`.

**Postările în premieră:** cât timp `early_access_until` e în viitor și omul nu e abonat, `locked` e `true`, iar `body` și `media_url` vin goale. Lacătul se aplică în backend, nu doar în pagină.

### Ziua festivalului (Onete)

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/transport/trips?date=&from=` | public. `TransportTrip[]`. Locul se cumpără prin coș: `addItem(trip.product.sku, qty, trip.selection)`. |
| GET | `/lodging` | public. `Lodging[]`, cu `verified` și `verified_checks`. |
| GET | `/live` | public. `LiveStatus` pentru vizitatori: aglomerația pe zone și avertizările care îi privesc. Fără estimare. |
| GET | `/organizer/live` | Rol `organizer`. `LiveStatus` cu estimarea pe 30 de minute și toate avertizările. |
| POST | `/organizer/simulate` `{scenario}` | Rol `organizer`. `normal`, `surge` (o zonă se umple) sau `heat` (caniculă). Pentru demo. |

- **Datele live sunt simulate** și pagina spune asta. `level`: `ok` sub 60% din capacitate, `busy` sub 80%, `crowded` sub 95%, `danger` peste.
- **Avertizarea cu 30 de minute înainte:** apare când estimarea pentru o zonă ajunge la `danger`, sau când temperatura și aglomerația trec împreună de prag (`kind: 'heat'`). O avertizare `critical` creează și o notificare pentru organizatori.
- Apa și primul ajutor sunt categorii din `Place` (`water` și `medical`), pe harta existentă.

### AI și studioul artistului (Petru)

| Metodă | Rută | Ce face |
|---|---|---|
| POST | `/moderation/check` `{text}` | `ModerationResult`. Pentru previzualizare în formulare. |
| GET | `/studio/overview` | Rol `artist`. `StudioOverview`: fani pe țări și pe limbi, cât revin, ce îi aduce înapoi, cererea pe orașe. |
| GET | `/studio/insights` | Rol `artist`. `StudioInsight[]`: fani care se îndepărtează, unde ar merita un concert, ce lansare a mers bine. Fiecare are cifrele pe care se bazează. |
| POST | `/studio/broadcast` `{text}` | Rol `artist`. Trimite mesajul urmăritorilor, fiecăruia tradus în limba lui, ca notificare. Întoarce `Broadcast`. |
| GET | `/studio/broadcasts` | Rol `artist`. Mesajele trimise. |

- **Asistentul** (`POST /assistant/chat`, neschimbat) răspunde în limba în care i se scrie; pentru un om logat, pornește de la `User.language`.
- **Fără cheie API totul merge în continuare:** moderarea cade pe o listă de cuvinte, traducerea pe textul original cu o notă, iar recomandările pe reguli simple peste aceleași cifre.

## Interfața Python internă (pentru tool-urile asistentului)

Petru nu apelează HTTP-ul propriu, ci importă direct funcțiile de mai jos.

**`app/core/services.py` (Ayan):**
```python
list_events(q=None, date_from=None, date_to=None, location=None, tag=None) -> list[dict]   # EventSummary
get_event(slug) -> dict | None                                                            # EventDetail
get_product(sku) -> dict | None                                                           # Product
create_cart() -> dict                                                                     # Cart
add_item(cart_id, sku, qty, selection=None) -> dict                                       # Cart (ValueError cu mesaj dacă nu se poate)
get_cart(cart_id) -> dict | None
```

**`app/content/store.py` (Onete):**
```python
list_places(category=None) -> list[dict]
list_locations() -> list[dict]
list_faq() -> list[dict]
get_regulament() -> str
camping_availability(date_from, date_to, guests) -> list[dict]
```

Până când implementările reale sunt gata, funcțiile pot întoarce date fixe (stub). Semnăturile nu se schimbă.

### Pentru WAVEZ

**`app/core/` (Ayan).** Sunt toate pe `main`.
```python
# auth.py: dependențe FastAPI
optional_user, require_user                        # ca până acum; user-ul are role, artist_slug, is_minor, language, country
require_role("artist")                             # 401 fără cont, 403 cu alt rol
get_user(user_id) -> dict | None

get_user(user_id) -> dict | None                   # User, cu role, is_minor, language, country
users_with_role(role) -> list[int]

# notifications.py
notify(user_id, kind, title, body, link=None) -> bool        # False dacă nu există contul
notify_many(user_ids, kind, title, body, link=None) -> int
notify_role(role, kind, title, body, link=None) -> int       # de ex. toți organizatorii

# points.py  (constante: ATTENDANCE, REFERRAL, CLIP, SUBSCRIPTION, VOTE)
award(user_id, reason, amount, description) -> None           # reason: attendance, referral, clip, purchase, subscription, vote, reward
award_once_per_day(user_id, reason, amount, description) -> bool

# family.py
parents_of(child_id) -> list[int]
children_of(parent_id) -> list[int]
is_parent_of(parent_id, child_id) -> bool

# wallet.py
balance(user_id) -> float
credit(user_id, amount, description) -> None                  # de ex. banii din revânzare

# subscriptions.py
is_subscribed(user_id, artist_slug) -> bool
subscribers(artist_slug) -> list[int]

# docstore.py: loc generic în baza de date, pentru date care trebuie păstrate între reporniri
put(collection, key, value: dict) -> None
get(collection, key) -> dict | None
find(collection, **equals) -> list[dict]           # find("community.follows", artist_slug="corali")
keys(collection) -> list[str]
delete(collection, key) -> None
```
Numele colecțiilor încep cu modulul tău (`community.follows`, `festival.trips`, `studio.broadcasts`), ca să nu se calce.

**`app/community/store.py` (Robert)**, folosit de studioul lui Petru:
```python
followers(artist_slug) -> list[int]                # id-urile conturilor care urmăresc artistul
demand(artist_slug) -> list[dict]                  # CityDemand, fără `voted`
posts(artist_slug) -> list[dict]                   # Post, cu likes și comments_count
```

**`app/ai/` (Petru)**, folosit de comunitatea lui Robert:
```python
moderation.check(text) -> dict                     # ModerationResult
translate.translate(text, target_language) -> str  # întoarce textul original dacă nu poate traduce
```

**`app/festival/store.py` (Onete)**, folosit de asistentul lui Petru:
```python
live_status() -> dict                              # LiveStatus pentru vizitatori
list_trips(date=None, origin=None) -> list[dict]   # TransportTrip
```

## Tipurile

Lista completă e în `frontend/src/api/types.ts`. Câmpurile JSON sunt în snake_case și sunt identice pe backend și pe frontend.

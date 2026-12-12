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

## Tipurile

Lista completă e în `frontend/src/api/types.ts`. Câmpurile JSON sunt în snake_case și sunt identice pe backend și pe frontend.

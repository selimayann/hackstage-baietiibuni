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
- Erorile au forma `{"detail": "mesaj pentru om, în română"}`, cu status 4xx.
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

**`Cart.warnings`** conține avertismente pentru om, de exemplu conflicte de program („Ai masă la 21:00 și concert la 21:00”).

### Checkout mock și bilete (Ayan)

| Metodă | Rută | Corp | Răspuns |
|---|---|---|---|
| POST | `/api/checkout/{cart_id}` | `CheckoutRequest` | `Order` (`status: "paid"`, plată simulată) |
| GET | `/api/orders/{number}` | – | `Order` cu `tickets[]` |
| GET | `/api/tickets/{code}` | – | `Ticket` |
| POST | `/api/tickets/{code}/personalize` | `{holder_name}` | `Ticket` |
| POST | `/api/tickets/{code}/checkin` | – | `Ticket` (`status: "checked_in"`) |

Checkout-ul **nu procesează plăți**. `payment_method` poate fi:
- `mock_card`: plată simulată, comanda e marcată imediat ca plătită;
- `mock_installments`: aceeași plată simulată, plus `installments_count`, din care se generează graficul de rate.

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

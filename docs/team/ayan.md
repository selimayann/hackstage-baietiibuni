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

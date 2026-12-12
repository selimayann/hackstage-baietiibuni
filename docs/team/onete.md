# Onete: hartă, locații, FAQ, regulament, camping, mese, padel

**Partea ta e stațiunea însăși:** unde sunt lucrurile, ce rezervi pe lângă bilet și răspunsurile la întrebări.

**Citește întâi:**
- `docs/RECON.md`, secțiunile 1 (rândul „Hartă”), 3, 4 („Totul în același coș”, „Hartă interactivă”) și 6 (Location, Camping, FAQ, Stand pe hartă, Pachete);
- `docs/API_CONTRACT.md`, secțiunea „Locuri, hartă, FAQ și rezervări”, plus `content/store.py` din interfața internă.

**Fișierele tale:** `backend/app/content/**`, `backend/app/routers/{places,bookings,content}.py`, `backend/app/data/{bookables,places,locations,faq}.json`, `backend/app/data/regulament.md`, `frontend/src/pages/places/**`, `frontend/src/components/places/**`.

## Ce face originalul (din RECON)

**Harta** [LIVE]:
- widget pe OpenStreetMap, cu 182 de standuri;
- căutare și filtre pe 12 categorii: Toalete, Intrări, Medical, Mâncare, Cafea, Shopping, Nightlife, Entertainment, Activități, Beauty, Evenimente, Info & servicii.

**Locațiile** [RSC]: ierarhie (`parent_id`, `children[]`), coordonate, culoare, tag-uri cu iconiță.

**Rezervările** [B] [LIVE]:
- camping cu disponibilitate pe zile (`structures[]`, `availability[{date, qty, price}]`, `bundles[]`);
- mese la Berărie (`AddTablesToCart`; formularul pare să ajungă într-un Google Sheet);
- padel (`AddPadelReservationToCart`).

**FAQ** [RSC]: `question`, `answer`, `category_id`, `category_title`, plus regulamentul în `/legal/*`.

**Cazarea:** e oferită prin partenerul valiza.ro, abia în checkout [B].

## Ce facem noi mai bine

- **O pagină „Cazare și camping”** (`/cazare`) cu disponibilitatea vizibilă înainte de checkout, nu ascunsă în el.
- **Mese și padel pe sloturi clare** (dată și oră), care merg în același coș cu biletul. Ayan verifică conflictele de program.
- **Harta legată de evenimente:** din pin ajungi la evenimentele locației, iar asistentul lui Petru poate cere „arată-mi pe hartă”.
- **FAQ cu căutare,** pe categorii.

## Task-uri, în ordine

1. **Datele fictive** (`backend/app/data/`):
   - `locations.json`: 4–6 locații inventate, aceleași slug-uri ca în `events.json` (te înțelegi cu Ayan);
   - `places.json`: ~40 de pini pe categorii, pe o zonă de litoral fictivă (coordonate aproximative, nume inventate);
   - `faq.json`: ~20 de întrebări în 4–5 categorii;
   - `regulament.md`: regulament fictiv, scurt, cu reguli de vârstă, obiecte interzise și acces;
   - `bookables.json`: produsele de camping (cort, glamping), mese și padel, ca `Product` cu `sku` și `fees`.
2. **`content/store.py`:** toate funcțiile din contract. **Prioritar, cu termen: prima oră.** Petru depinde de ele.
3. **Routerele:**
   - `places.py`: `/api/places`, `/api/locations`, `/api/locations/{slug}`;
   - `content.py`: `/api/faq`, `/api/regulament`;
   - `bookings.py`: disponibilitatea pentru camping, mese și padel. Stocul scade prin checkout-ul lui Ayan.
4. **`MapPage.tsx`** (`/harta`):
   - hartă Leaflet sau MapLibre cu tile-uri OSM (atribuire obligatorie);
   - pini colorați pe categorii, filtre ca butoane, căutare și listă laterală sincronizată cu harta;
   - suport pentru `?place=<slug>`, ca să deschidă un pin (folosit de asistent).
   - Leaflet se instalează în `frontend/package.json`. Anunță echipa când adaugi o dependență.
5. **`LocationPage.tsx`:** locația cu descrierea, sub-locațiile și evenimentele ei, plus mini-hartă.
6. **`Stay.tsx`** (`/cazare`):
   - camping: interval și număr de persoane, opțiunile cu preț pe noapte și total cu comisioane, „Adaugă în coș” (`useCart().addItem` cu `selection`);
   - mese și padel: dată, apoi sloturile disponibile, apoi „Rezervă”.
7. **`Faq.tsx`:** FAQ pe categorii, cu căutare, acordeon accesibil și link spre regulament.

## Dependențe

- **Ayan:** coșul trebuie să cunoască SKU-urile din `bookables.json` (le încarcă store-ul lui).
- **Denis:** componentele UI.

## Pentru demo

Arată harta cu filtre și căutare, apoi camping și o masă puse în același coș cu biletul.

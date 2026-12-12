# Robert: descoperire (acasă, evenimente, calendar, eveniment, artist, căutare)

**Partea ta e ce vede omul primul:** cum găsește un eveniment și cum alege biletul.

**Citește întâi:**
- `docs/RECON.md`, secțiunile 3, 4 („Bilete”), 5 (pașii 1–3) și 6 (Event, Product, Artist, Happening);
- `docs/API_CONTRACT.md`, secțiunea Catalog;
- `frontend/src/api/types.ts`.

**Fișierele tale:** `frontend/src/pages/discovery/**`, `frontend/src/components/discovery/**`.

Folosești:
- `getEvents`, `getEvent`, `getArtist` și `search` din `src/api/client.ts`;
- `useCart().addItem(...)` din `src/state/CartContext.tsx`.

## Ce face originalul (din RECON)

**Descoperire** [P]:
- homepage-ul;
- `/calendar`, pe săptămâni, cu butoanele „Ia bilet”, „Află mai multe” și „Rezervă masă”;
- `/events`, cu serii de evenimente.

**Pagina evenimentului** [LIVE]: dată, oră, locație, reguli pentru minori, artiști, distribuire, butonul „de la X RON”.

**Selectorul de bilete** [LIVE]:
- se deschide la `?ticketSelection=true`, cu tab-urile „Bilete de o zi” și „Camping”;
- fiecare categorie are zone, beneficii și cantitate aleasă cu `−`/`+`;
- urmează „Cumpără”, apoi „Continuă la checkout”;
- prețul include comisionul de emitere, iar restul comisioanelor apar abia în coș [B].

**Valuri de vânzare:** prețul curent și prețul următorului val, cu data de start [RSC].

## Ce facem noi mai bine (RECON §9)

- **Comisioanele, defalcate pe fiecare categorie de bilet:** „120 RON bilet + 6 RON emitere + 3 RON platformă = 129 RON”, adică `base_price`, `fees` și `price_total`. Fără surprize în coș.
- **Valul următor, vizibil:** „Prețul crește la 149 RON în 3 zile”, ca să încurajeze cumpărarea.
- **Filtre clare** în calendar și în listă (zi, locație, gen sau tag) și căutare rapidă.

## Task-uri, în ordine

1. **Componente** (`components/discovery/`):
   - `EventCard`;
   - `PriceTag`, care afișează `price_total` și „include comisioane”;
   - `FeeBreakdown`;
   - `TicketTierCard` (zone, beneficii, badge, stoc, sold out, val).
   - Până când Ayan livrează API-ul, folosește date de test locale, dar cu tipurile din `types.ts`.
2. **`Events.tsx`:** listă cu filtre (locație, tag, interval de date) și căutare, cu stări de încărcare, gol și eroare.
3. **`EventDetail.tsx`:**
   - hero, detalii, reguli și vârstă, artiști, program (happenings);
   - **selectorul de bilete**: cantitate cu `−`/`+`, alegerea zilei când `needs_selection === 'day'` și total live cu defalcare;
   - butonul „Adaugă în coș”, care apelează `useCart().addItem` și apoi trimite spre `/cos`.
4. **`Calendar.tsx`:** vizualizare pe săptămâni, cu evenimentele pe zile și butoanele „Ia bilet” și „Detalii”.
5. **`Home.tsx`:** evenimentele recomandate (`is_featured`), următoarele zile, locațiile cu link spre harta lui Onete și invitația către asistent.
6. **`ArtistPage.tsx`:** artistul și evenimentele lui. Adaugă și o bară de căutare (`search`) în componentele tale.
7. **Polish:** responsive pe mobil, accesibilitate (focus, etichete, contrast), componentele UI ale lui Denis când apar.

## Dependențe

- **Ayan:** API-ul de catalog (în prima oră).
- **Denis:** componentele UI. Până atunci folosești Tailwind simplu.
- **Onete:** componenta de alegere a camping-ului, dacă vrei tab-ul „Camping” în eveniment. Până atunci pui un link spre `/cazare`.

## Pentru demo

Arată fluxul de la pagina de acasă la eveniment, alegerea a două bilete cu totalul transparent și adăugarea în coș.

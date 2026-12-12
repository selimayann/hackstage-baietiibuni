# Alex: coș, checkout simulat, confirmare, portofel de bilete

**Partea ta e fluxul de cumpărare.** E momentul în care originalul pierde oameni, iar noi îl facem clar și corect.

**Citește întâi:**
- `docs/RECON.md`, secțiunile 4 („Checkout”, „După cumpărare”), 5 (pașii 4–8), 6 (Cart, Order, Ticket, InstallmentPlan) și 9;
- `docs/API_CONTRACT.md`, secțiunile Coș și Checkout mock;
- `frontend/src/api/types.ts`.

**Fișierele tale:** `frontend/src/pages/checkout/**`, `frontend/src/components/checkout/**`.

Folosești:
- `useCart()` (coșul, rezervarea, cuponul);
- `checkout`, `getOrder`, `getTicket`, `personalizeTicket` și `checkinTicket` din `client.ts`.

## Ce face originalul (din RECON)

**Checkout-ul** [LIVE]:
- cronometrul „FINALIZEAZĂ COMANDA ÎN: 05:00” pornește chiar și cu coșul gol;
- formularul „Detalii contact”: email, prenume, nume, telefon cu prefix de țară, țară, oraș, județ;
- trei checkbox-uri, dintre care unul fără etichetă vizibilă;
- butonul „Continuă la plată”;
- cu coșul gol apare „Niciun eveniment selectat”.

**În culise** [B]:
- comisioanele de rezervare, de platformă și de rate apar abia în coș;
- cupoane, upsell, rate;
- o ofertă la ieșire care cere emailul;
- urmărirea abandonului.

**După plată** [B]:
- `/checkout/confirmation` și `GetTicketsByOrder`;
- biletul are cod de bare, personalizare cu termen limită, check-in online și descărcare prin link semnat.

## Ce facem noi mai bine (RECON §9)

- **Cronometru corect:** apare doar dacă ai produse în coș, cu buton „Mai am nevoie de timp” (prelungire o dată). Când expiră, apare un mesaj clar.
- **Nicio surpriză:** comisioanele pe tip, aceleași ca la alegerea biletului, plus taxa de rate afișată imediat ce alegi ratele.
- **Formular simplu:** doar ce trebuie, cu validare pe loc, checkbox-uri cu etichete clare și fără bife ascunse de marketing.
- **Bilet digital tip portofel:** QR mare, personalizare, check-in și partajare către prieteni prin link `/bilet/:code`.

## Task-uri, în ordine

1. **`CartPage.tsx`:**
   - produsele grupate pe eveniment sau tip, cu cantitate `−`/`+` și ștergere;
   - `selection` afișat lizibil (zi, interval, oră);
   - `warnings` vizibile (conflicte de program);
   - cuponul;
   - totalul defalcat: `subtotal_base`, comisioanele pe tip, reducerea, `grand_total`.
2. **`HoldTimer`** (`components/checkout/`): numără invers până la `hold_expires_at` și oferă prelungirea (`extendHold`) dacă `can_extend`. Folosește-l în coș și în checkout.
3. **`Checkout.tsx`:**
   - **Formularul:** email, prenume, nume, telefon, cu validare și mesaje în română.
   - **Termenii:** un singur checkbox obligatoriu, clar.
   - **Plata:** „Card (simulat)” sau „În rate (simulat)”, cu alegerea numărului de rate și afișarea taxei.
   - **Rezumatul comenzii,** pe lângă formular.
   - **Butonul „Plătește (demo)”:** apelează `checkout`, golește coșul (`replaceCart(null)`) și trimite spre `/comanda/:number`.
   - **Avertisment vizibil:** „Plată simulată, nu se percep bani”.
4. **`Confirmation.tsx`:** mulțumire, numărul comenzii, totalul, graficul de rate (dacă există) și biletele cu QR (`qrcode.react`, din `qr_payload`).
5. **`TicketView.tsx`** (`/bilet/:code`): biletul ca în portofel, cu QR mare, eveniment, zi, titular și status.
   - personalizare: titularul, prin `personalizeTicket`;
   - „Check-in online” (`checkinTicket`);
   - „Trimite unui prieten”: copiază link-ul.
6. **`MyTickets.tsx`:** biletele din comenzile salvate local (numerele de comandă în `localStorage`), grupate pe eveniment.
7. **Polish:** stări de încărcare, eroare și gol, mobil-first (checkout-ul e folosit mai ales pe telefon) și accesibilitate pe formular.

## Dependențe

- **Ayan:** coșul și checkout-ul în API. Până atunci folosești un `Cart` de test cu tipurile din `types.ts`.
- **Denis:** componentele UI.

## Pentru demo

Arată coșul cu defalcarea, cronometrul cu prelungire, plata în rate simulată și biletul QR personalizat și partajat.

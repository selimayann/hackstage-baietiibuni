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

## Schimbări din core care te privesc (de la Ayan, 12 dec)

Citește-le înainte de task-uri. Detaliile sunt în `docs/API_CONTRACT.md`, secțiunile „Checkout mock și bilete” și „Conturi”.

**Ai de făcut: issue #42** (`gh issue view 42`)
- `Ticket` are câmpul nou `can_manage`. E `false` pentru cine a primit doar linkul biletului.
- În `TicketView.tsx`, când `can_manage` e `false`, ascunde butonul „Check-in online” și pune un text scurt: doar cumpărătorul poate personaliza biletul sau face check-in online.
- Opțional: `/comanda/:number` deschis pe alt dispozitiv, fără cont, dă acum 404. Mesajul poate spune să deschidă comanda de pe dispozitivul cu care a cumpărat sau să intre în cont.

**De știut, fără nimic de schimbat**
- **Comenzile și biletele au token.** Numerele de comandă sunt la rând, deci comanda se deschide doar cu tokenul primit la checkout sau din contul cumpărătorului. `client.ts` ține minte tokenul și îl trimite singur: `getOrder`, `getTicket`, `personalizeTicket` și `checkinTicket` se apelează ca până acum. Nu scrie fetch-uri proprii.
- **Erori noi:** 403 la personalizare sau check-in pe biletul altcuiva, 404 la o comandă la care nu ai acces, 429 când sunt prea multe cereri. Arată mesajul din `detail`.
- **Conturi:** `useAuth()` din `src/state/AuthContext.tsx`. După login, comenzile făcute ca vizitator din același browser se leagă singure de cont, deci `getMyOrders()` le întoarce.
- **Site-ul public:** https://valuri.onrender.com. Fiecare merge pe `main` se publică singur în câteva minute, deci `main` trebuie să meargă mereu.
- **Baza de date:** conturile, coșurile, comenzile, biletele și stocul stau în PostgreSQL (în Docker) sau SQLite (local, fără configurare). După pull: `pip install -r requirements.txt` în `backend/`, sau `docker compose up --build`.
- **Locațiile au nume noi** (Art. 9.1): Scena Dunelor (`scena-dunelor`), Faleza Valurilor (`faleza-valurilor`), Curtea cu Nuci (`curtea-cu-nuci`). Scena Plajei rămâne. Trei evenimente au slug nou: `luna-valcu-faleza-10-iul`, `seara-de-jazz-curte-12-iul`, `balkan-night-curte-19-iul`.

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

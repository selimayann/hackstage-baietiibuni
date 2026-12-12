# RECON: cum funcționează nibiru.net

Analiză pasivă făcută pe 12 decembrie 2026, la HACKSTAGE 2026, cu acordul organizatorilor (NIBIRU e partener al evenimentului).

**Ce am făcut:**
- am deschis pagini publice ca vizitator, rar (1–2 secunde între request-uri);
- am citit `sitemap.xml` și `robots.txt`;
- am descărcat bundle-urile JS/CSS ale site-ului;
- am observat request-urile pe care browserul le face singur.

**Ce n-am făcut:** fuzzing sau scanare, creare de cont, adăugare în coș, trimitere de formulare, checkout sau plată.

Documentul descrie doar **structura**, fără date personale, token-uri sau cookie-uri. Codul de pe nibiru.net nu se copiază în proiect (Art. 5.2, 8.2), iar logo-urile, pozele, textele și mărcile NIBIRU nu se folosesc (Art. 9.1).

## Surse

Fiecare concluzie are sursa între paranteze drepte:

| Cod | Ce înseamnă |
|---|---|
| **[LIVE]** | request-uri văzute în Chrome DevTools, navigând ca vizitator |
| **[H]** | header-e HTTP |
| **[S]** | `sitemap.xml` |
| **[RSC]** | date serializate în HTML (React Server Components) |
| **[B]** | căutare directă în bundle-urile JS |
| **[REA]** | analiza statică REA. Dovezile sunt exportate în `docs/rea-evidence-checkout.json`, analiza `ev_7e17e30c…` pe bundle-urile de checkout. Prima analiză, pe tot site-ul (`ev_8d0c6ec0…`), nu a fost exportată înainte de repornirea REA. |
| **[P]** | textul vizibil din pagini |

## 1. Stack tehnic

| Ce | Concluzie | Sursa |
|---|---|---|
| Frontend | Next.js cu App Router și React Server Components, build cu Turbopack | [H], [B], [LIVE] |
| Limbi | RO implicit, EN la `/en`, cookie `NEXT_LOCALE`; middleware-ul rescrie `/x` în `/ro/x` | [H], [S] |
| Găzduire | Cloudflare în față | [H], [LIVE] |
| Backend comerț | Event Platform Systems (EPS), cel mai probabil peste Magento 2. Operații tipic Magento: `createEmptyCart`, `setGuestEmailOnCart`, `country(id){available_regions}` | [B], [LIVE], [P] „Ticketing powered by EPS” |
| Securitate API | token CSRF din `POST /api/csrf`, cookie `__Host-nibiru_csrf` și header `x-nibiru-request` la fiecare apel | [LIVE] |
| Stare client | coșul ținut într-un store client (`useCartStore`) | [B] |
| Plăți | trei metode: BT iPay (`btrl_ipay`, redirect, afișată ca metodă principală), Netopia (formular criptat trimis către Netopia) și card de reducere BT (`btDiscount`). Plus rate. | [B], [P] |
| Hartă | widget propriu (`nibiru-widget__map`) „powered by OMNIS”, pe date OpenStreetMap, randat pe canvas. CSP-ul permite și Mapbox. | [LIVE], [H] |
| Tracking | GTM, GA4, Google Ads, Meta, TikTok, Microsoft Clarity, Contentsquare, Cookiebot | [LIVE], [H] |
| Parteneri | login cu Google și eMAG; cazare prin valiza.ro, afișată în checkout | [B] |

## 2. Cum circulă datele [LIVE]

1. **RSC (pagini randate pe server).** Majoritatea conținutului vine gata randat. La fiecare încărcare, browserul preîncarcă în fundal aproximativ 10 rute: `/`, `/checkout`, `/auth`, `/events`, `/calendar`, `/locations`, `/promenada`, `/harta`, `/intrebari-frecvente`, `/profile`.
2. **Server actions.** De exemplu `POST /calendar` cu header-ul `next-action` și corpul `["<url_key>","ro"]` întoarce evenimentul ca JSON (`fetchEventAction`).
3. **`POST /api/graphql`.** Proxy către GraphQL-ul NIBIRU. Văzute live: `NibiruEvent`, `CountryRegions`, `GetCustomer`.
4. **`POST /api/eps`.** Proxy separat către GraphQL-ul EPS. Văzut live: `AvailableCampingStructures`.
5. **Apeluri mici:**
   - `GET /api/time` întoarce `{nowUtc}` și sincronizează cronometrele;
   - `GET /api/auth/session` întoarce `{authenticated}`.

## 3. Harta site-ului [S] [REA] [LIVE]

**Publice, din sitemap (214 URL-uri în română):**
- evenimente: `/events`, `/events/[serie]` (5), `/event/[slug]` (144)
- știri: `/article/[slug]` (39), `/noutati`
- locații: `/location/[slug]` (6), `/places/[slug]`
- utile: `/calendar`, `/program`, `/harta`, `/promenada`, `/pachete`, `/transport-autocar[/oraș]`, `/cum-ajungi`, `/intrebari-frecvente`
- despre: `/despre`, `/cariere`, `/contact[/business]`
- legal: `/legal/regulament`, `/legal/regulament-campanie`, `/legal/acord-parental`, `/legal/politica-de-confidentialitate`, `/legal/cookies`, `/legal/politica-de-rambursare`

**Care nu apar în sitemap:**
- `/auth`, `/profile?section=tickets`
- `/checkout`, `/checkout/confirmation`, `/order-confirmation`
- `/tickets`, `/presale`, `/azi`, `/promenade-anyday`, `/artist/[slug]`, `/locations`
- `/pers-dizabilitati` (are un formular Google Forms extern, blocat de CSP în browser)

**Externe:** `presa.nibiru.net` (acreditare presă).

## 4. Funcționalități [B] [P] [LIVE]

**Bilete**
- Fiecare eveniment are mai multe categorii, de exemplu General Access, General Access Plus (intrare prioritară) și Golden Circle (zona din fața scenei).
- Fiecare categorie afișează zonele incluse și beneficiile.
- Prețul afișat include deja comisionul de emitere, scris explicit.
- Vânzarea merge pe valuri: prețul curent și prețul următorului val, cu data de start.

**Totul în același coș:**
- bilete
- camping (`AddCampingToCart`, cu disponibilitate pe zile)
- mese la Berărie (`AddTablesToCart`)
- padel (`AddPadelReservationToCart`)
- pachete (`/pachete`)

**Checkout:** cupoane, upsell (`GetUpsellProducts`), rate (`InstallmentOptionsForCart`, `SetInstallmentsOnCart`) și ofertă de cazare valiza.ro (`/api/valiza-listings?location&check_in&check_out`).

**După cumpărare:**
- bilete și comenzi în profil;
- personalizare (`CreatePersonalization`, `PickPersonalizationDay`);
- check-in online;
- upgrade de bilet;
- descărcare prin link semnat, fără cont (`DownloadTicketBySignature`, `DownloadVoucherBySignature`);
- comandă ca vizitator (`GetGuestOrder`).

**Rate:** plătești o rată acum, plătești tot restul, schimbi cardul sau anulezi planul.

**Cont:**
- înregistrare cu OTP (`RequestRegistrationOtp`, `VerifyRegistrationOtp`);
- login social cu Google și eMAG, cu deconectare;
- resetare parolă;
- adrese salvate, folosite la precompletarea checkout-ului.

**Altele:**
- căutare (`NibiruSearch`), newsletter, contact (`ContactUs`, `/api/sheets/*`);
- temă light/dark, comutator de limbă;
- distribuire pe WhatsApp sau prin link.

**Hartă interactivă** [LIVE]:
- 182 de standuri, cu căutare;
- filtre pe 12 categorii: Toalete, Intrări, Medical, Mâncare, Cafea, Shopping, Nightlife, Entertainment, Activități, Beauty, Evenimente, Info & servicii.

## 5. Fluxul utilizatorului

1. **Descoperire** [P]: homepage, `/calendar` (pe săptămâni, cu butoanele „Ia bilet”, „Află mai multe”, „Rezervă masă”) sau `/events`.
2. **Pagina evenimentului** [LIVE]: dată, oră, locație, regulile pentru minori, artiști, distribuire.
3. **Selecția de bilete** [LIVE]: se deschide la `?ticketSelection=true`, cu tab-urile „Bilete de o zi” și „Camping”. Alegi cantitatea cu `−`/`+`, apeși „Cumpără”, apoi „Continuă la checkout”.
4. **Coșul** [B]: `CreateEmptyCart`, apoi `AddProductsToCart` (sau `...WithSelection` pentru zile ori loc). Coșul stă în store-ul de pe client.
5. **Checkout** [LIVE] (deschis cu coșul gol) și [B]:
   - **Cronometru „FINALIZEAZĂ COMANDA ÎN: 05:00”.** E calculat o singură dată, la deschiderea paginii (`Date.now() + 300 s`), și pornește chiar și cu coșul gol.
   - **Formularul „Detalii contact”:** email, prenume, nume, telefon (prefix de țară și număr), țară, oraș, județ. Lista de județe vine din `CountryRegions`.
   - **Precompletare:** pentru un utilizator logat, formularul se completează din `GetCustomer` (nume, email, adresa implicită de facturare).
   - **Trei checkbox-uri:** regulamentul evenimentului și politica de confidențialitate; termenii operatorului de ticketing EPS, cu acord pentru transmiterea datelor; un al treilea, fără etichetă vizibilă (cel mai probabil newsletter, deducție).
   - **Butonul „Continuă la plată”**, cu mesajul „Plata este procesată securizat de BT iPay”.
   - **Coș gol:** apare „Niciun eveniment selectat” și un îndemn să te întorci pe pagina principală.
6. **Plata** [B]:
   - BT iPay: `SetPaymentMethodOnCart`, apoi `PlaceRedirectPaymentOrder`, care întoarce `redirectUrl`.
   - Card de reducere BT: `PlaceRedirectPaymentOrderWithDiscountCard`.
   - Netopia: `PlaceNetopiaOrder`, apoi un formular criptat trimis către Netopia.
   - Înainte de redirect, comanda se salvează cu `POST /api/checkout/store-pending`.
7. **Confirmarea** [B] [REA]: navigare la `/checkout/confirmation`, apoi `GetTicketsByOrder`. Biletele au cod de bare, personalizare și check-in.
8. **Recuperarea abandonului** [B]:
   - **Abandon:** când trimiți datele de contact, `/api/checkout/track-abandon` primește email, prenume și coșul.
   - **Ofertă la ieșire:** un modal „exit offer” apare o singură dată pe sesiune (`sessionStorage`). Cere email, iar `POST /api/checkout/exit-offer` întoarce un cod de reducere. Endpoint-ul are limită de request-uri (429).

## 6. Modelul de date

**Event** [LIVE] [RSC]
- identitate: `id`, `sort_order`, `title`, `url_key`, `event_start`, `event_end`
- prezentare: `short_description`, `description` (HTML), `additional_information`, `portrait_poster`, `landscape_poster`, `promo_banner`, `promo_video`, `is_featured`
- legături: `location_id`, `sublocation_id`, `place_id`, `faq_category_id`
- vânzare: `current_sale_min_price`, `next_sale_min_price`, `next_sale_start`
- liste: `artists[]`, `rules[]`, `products[]`, `happenings[]`, `tags[]`

**Product (categoria de bilet)** [LIVE] [RSC]
- identitate: `product_id`, `sku`, `name`
- prezentare: `short_description`, `description`, `additional_info`, `highlight_color`, `badges[]`, `ticket_group`
- preț: `price`, `old_price`, `price_final`, `price_label`, `price_note`, `special_from_date`, `special_to_date`
- comision: `fee_amount`, `fee_type`
- rate: `installments_enabled`, `installments_max_count`, `installments_fee_type`, `installments_fee_amount`
- disponibilitate: `nr_of_days`, `status`, `stock`, `is_soldout`

**Artist** [RSC]: `id`, `name`, `image`, `url_key`. Are pagină proprie la `/artist/[slug]`.

**Location / Place** [RSC]
- identitate: `id`, `parent_id` (ierarhie), `title`, `url_key`, `place_type`
- hartă: `latitude`, `longitude`, `show_on_map`, `highlight_color`
- imagini: `portrait_image`, `landscape_image`
- `tags[]` cu iconiță și `children[]`

**Happening** [B]: activitate dintr-un eveniment: `start_at`, `end_at`, `start_hour`, `end_hour`, `is_active`, `event_id`.

**Camping** [LIVE] [B]: `structures[]` cu `capacity`, `min_qty`, prețuri, `availability[{date, qty, price, bundle_only}]` și `bundles[]`.

**Cart** [B]: `items[{uid, sku, quantity, selection}]`, plus `padelBookings[]`, mese și camping. Prețuri pe componente: `subtotal`, `discounts[]`, `booking_fee`, `platform_fee`, `installment_fee`, `grand_total`, `currency`. Mai are `coupons[]` și `payment_methods[]`.

**Order** [B]: `orderNumber`, `redirectUrl`, `chargedTotal`. Există și comandă de vizitator (`GetGuestOrder`) și comenzi în cont (`CustomerOrders`, `CustomerOrderByNumber`).

**Ticket** [B]
- identitate: `barcode`, `status`, `mapping_name`, `price`
- personalizare: `allow_personalization`, `personalize_deadline`, `must_pick_day`
- check-in: `allow_checkin`, `checkin_done`
- legături: `available_upgrades[]`, `linked_event`

**InstallmentPlan** [B]: planuri de rate în cont, cu `schedule[{amount}]` per număr de rate. Acțiuni: plătește rata, plătește tot restul, schimbă cardul, anulează planul.

**Customer** [LIVE], doar structura:
- date: `firstname`, `lastname`, `email`, `date_of_birth`, `gender`, `created_at`, `is_subscribed`
- adrese: `addresses[{id, firstname, lastname, street[], city, region{region, region_id}, country_code, telephone, default_billing}]`

**FAQ** [RSC]: `question`, `answer`, `category_id`, `category_title`, `is_active`. Evenimentul trimite la o categorie de FAQ prin `faq_category_id`.

**Article / pagini de conținut** [RSC]: blocuri de conținut randate pe server (`hero`, `eyebrow`, `heading`, `subtitle`, `body`, `cta`, `badge`). Nu există o operație GraphQL dedicată pe client.

**Pachete** [RSC]: evenimente cu `products[]`, adică aceeași structură ca Event și Product.

**Transport** [RSC]: pagini de conținut pe oraș, cu animații declarate în date. Nu am găsit un model separat.

**Stand pe hartă** [LIVE]: `name` și `category` (cele 12 categorii de mai sus). Coordonatele sunt în widget-ul OMNIS.

## 7. API-urile

**GraphQL (peste 70 de operații)** [B]. Cele observate live sunt marcate cu ★.

- **Conținut:** `NibiruEvent`★, `NibiruEvents`, `NibiruEventWithProducts`, `NibiruEventsWithProducts`, `NibiruHappening(s)`, `NibiruSearch`, `NibiruSettings`, `NibiruProductsForSelection(location_ids, dates)`, `AvailableCampingStructures`★, `EpsReservations`
- **Coș:**
  - `GetCart`, `CreateEmptyCart`, `AddProductsToCart(WithSelection)`, `AddCampingToCart`, `AddTablesToCart`, `AddPadelReservationToCart`
  - `UpdateCartItems`, `UpdateCartSelectionQuantity`, `RemoveItemFromCart(Light)`
  - `Apply/RemoveCouponToCart`, `GetUpsellProducts`
- **Checkout:**
  - `CountryRegions`★, `SetGuestEmailOnCart`, `SetBillingAddressOnCart`, `SetShippingAddressOnCart`
  - `GetPaymentMethods`, `SetPaymentMethodOnCart`, `InstallmentOptionsForCart`, `SetInstallmentsOnCart`
  - `PlaceOrder`, `PlaceRedirectPaymentOrder(WithDiscountCard)`, `PlaceNetopiaOrder`
- **Cont:**
  - `GetCustomer`★, `GetCustomerAttributes`, `CreateCustomer`, `UpdateCustomer`, `Create/UpdateCustomerAddress`
  - `GenerateCustomerToken`, `SocialLogin`, `CustomerSocialAccounts`, `DisconnectSocialAccount`
  - `RequestRegistrationOtp`, `VerifyRegistrationOtp`, `RequestPasswordResetEmail`, `ResetPassword`
  - `SubscribeEmailToNewsletter`
- **Comenzi și bilete:**
  - `CustomerOrders`, `CustomerOrderByNumber`, `GetGuestOrder`, `GetTicketsByOrder`, `CustomerTickets(Lean)`
  - `CreatePersonalization`, `PickPersonalizationDay`, `CreateCheckinOnline`, `CreateTicketUpgrade`
  - `DownloadTicket`, `DownloadTicketBySignature`, `DownloadVoucherBySignature`, `DownloadOrder`
- **Rate:** `CustomerInstallmentPlans`, `PayInstallmentNow`, `PayAllRemainingInstallments`, `UpdateInstallmentCard`, `CancelInstallmentPlan`
- **Altele:** `ContactUs`

**REST în Next.js:**
- văzute live [LIVE]: `/api/time`, `/api/csrf`, `/api/auth/session`
- găsite în cod [B]:
  - autentificare: `/api/auth/{google,logout}`
  - checkout: `/api/checkout/{store-pending,netopia-redirect,track-abandon,exit-offer}`
  - formulare: `/api/sheets/{book-table,contact-business}`
  - altele: `/api/eps/clear-etoken`, `/api/valiza-listings`

## 8. Ce rămâne neverificat (intenționat)

- **Coșul, plasarea comenzii și plata.** Ar fi însemnat să creez coș sau comandă pe serverul lor. Structura lor e cea din cod.
- **Ce fac rutele `/api/*` pe server**, cu excepția celor trei observate live.
- **Cum se calculează `x-nibiru-request`.** N-am investigat, ar depăși analiza pasivă.
- **Conținutul versiunii `/en`.** Am confirmat doar că există.

## 9. Ce putem face mai bine (pentru juriu)

| Idee | Criterii | De ce |
|---|---|---|
| **Prețul total de la început** | impact, aplicabilitate | La ei, comisioanele de rezervare, de platformă și de rate apar abia în coș [B]. La noi apar defalcate chiar la alegerea biletului. |
| **Cronometru corect** | funcționalitate, UX | Al lor pornește și cu coșul gol [LIVE]. Al nostru pornește doar când coșul are produse și se poate prelungi o dată. |
| **Asistent AI (Claude)** | originalitate, impact | Răspunde la întrebări din regulament și FAQ și face un plan de vacanță (zile, evenimente, camping, transport, buget), pus direct în coș. |
| **Un singur coș pentru tot** | funcționalitate | Bilet, masă, camping și padel în aceeași comandă, cu verificare de conflicte de program. |
| **Bilet digital după plată** | funcționalitate, prezentare | QR, personalizare și check-in ca într-un wallet, plus partajarea biletelor în grup. |
| **Aplicație ușoară și accesibilă** | impact, prezentare | Originalul încarcă ~70 de chunk-uri JS și 8+ servicii de tracking [LIVE]. Al nostru poate fi mult mai ușor, cu WCAG și Lighthouse ca dovadă. |

## 10. Arhitectura noastră (stack decis)

- **Frontend:** Vite + React + TypeScript (`frontend/`)
- **Backend:** Python FastAPI (`backend/`), cu SQLite sau seed JSON și date fictive după modelul de la secțiunea 6
- **Asistent AI:** Claude prin Messages API, cu tool-uri proprii (caută evenimente, verifică disponibilitatea, adaugă în coș)
- **Checkout:** doar mock. Fără plăți reale și fără niciun apel către nibiru.net.

Tema exactă a challenge-ului nu e trecută aici încă și trebuie confirmată de echipă.

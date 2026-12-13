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
| POST | `/api/cart/{cart_id}/items` | `{sku, qty, selection?, for_user_id?}` | `Cart` |
| PATCH | `/api/cart/{cart_id}/items/{uid}` | `{qty}` | `Cart` |
| DELETE | `/api/cart/{cart_id}/items/{uid}` | – | `Cart` |
| POST | `/api/cart/{cart_id}/coupon` | `{code}` | `Cart` (sau 400) |
| DELETE | `/api/cart/{cart_id}/coupon` | – | `Cart` |
| POST | `/api/cart/{cart_id}/extend` | – | `Cart` (prelungește rezervarea o singură dată) |

**Cumpărat pentru copil (`for_user_id`, WAVEZ):** părintele pune în coș o linie pentru un copil legat de contul lui (de exemplu locul în autobuz, din „Rezervă autobuzul” de pe `/familie`). Linia din `Cart` și din `Order` are `for_user_id` și `for_name` (prenumele copilului). 403 fără cont sau dacă nu e copilul lui; linia nu se amestecă cu aceeași linie pentru tine. La plată se verifică din nou legătura (403, nimic plătit, dacă s-a rupt), apoi biletele liniei trec singure la copil, exact ca `POST /tickets/{code}/assign`: `assigned_to`, `holder_name` pe numele lui, notificare, cumpărător rămâne părintele. În client: `addItem(sku, qty, selection, forUserId)`.

**Al cui e coșul:** coșul unui vizitator merge pe id. La prima acțiune făcută cu un cont, coșul devine al acelui cont; de atunci, alt cont sau un vizitator primește 404 pe toate rutele de coș și la `POST /api/checkout/{cart_id}`. La intrarea în cont, coșul de vizitator rămâne al omului. Pentru alte rute care primesc `cart_id`: `services.cart_access(cart_id, user_id)`.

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
| POST | `/api/tickets/{code}/upgrade` | `{to_sku}` | `Ticket` cu noua categorie și același cod. Diferența e plătită simulat. `to_sku` e cel din `Ticket.upgrade`; 409 dacă oferta s-a schimbat sau biletul e la revânzare |
| POST | `/api/tickets/{code}/refund` | – | `Ticket` (`status: "cancelled"`). Banii înapoi pe asigurare, în portofelul contului care are comanda (la plata în rate, doar ratele scadente până azi; restul ratelor biletului se anulează). Punctele primite pentru bilet se iau înapoi; 409 fără asigurare, după începerea evenimentului sau la o comandă fără cont |
| PUT | `/api/cart/{id}/insurance` | `{selected}` | `Cart`. Asigurarea biletelor la evenimente (5%, oprită din start): `Cart.insurance {available, percent, amount, selected}`, iar linia apare în `totals.fees` cu `type: "insurance"` |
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
| GET | `/api/demo/accounts` | — | `DemoAccounts` `{enabled, accounts: [{email, first_name, last_name, kind: parent\|child\|adult\|artist\|organizer, label, about}]}`: conturile de demo pentru pagina de intrare; `enabled: false` și listă goală fără `DEMO_SEED=1`. Fără parolă. |
| POST | `/api/demo/login` | `{email}` | `AuthResult` și cookie-ul de sesiune: intră într-un cont de demo fără parolă. 404 fără `DEMO_SEED=1` sau pentru alt email decât cele de demo. Limită: 20 pe minut. |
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
| `scena-dunelor` | NIBIRU Arena |
| `faleza-valurilor` | Promenada NIBIRU |
| `curtea-cu-nuci` | Berăria NIBIRU by Ursus |
| `scena-plajei` | NIBIRU Central Stage |
| `arena-zenit` | Arena Națională, București (planeta `zenit`) |
| `parcul-brumar` | Cluj Arena și Parcul Central, Cluj-Napoca (planeta `brumar`) |

**Formatul `bookables.json`** pe care îl citește store-ul lui Ayan: o listă de produse sau `{"products": [...]}`. Câmpurile:
- obligatorii: `sku`, `name`, `kind` (`camping`, `table` sau `padel`), `base_price`, `stock`, `needs_selection`;
- `needs_selection`: `range` pentru camping (prețul se înmulțește cu numărul de nopți), `slot` pentru mese și padel;
- opționale: `fees` (altfel se aplică politica standard), `duration_minutes` pentru sloturi (implicit 120, folosit la conflicte de program), `perks`, `description`.

Camping-ul, mesele și padel-ul sunt `Product` normale, cu `sku`, definite în `backend/app/data/bookables.json`. Le adaugi în coș prin `POST /api/cart/{id}/items`, cu `selection`. Catalogul lui Ayan încarcă și acest fișier, așa că coșul le cunoaște prețul.

### Asistent AI (Petru)

| Metodă | Rută | Corp | Răspuns |
|---|---|---|---|
| POST | `/api/assistant/chat` | `{messages: ChatMessage[], cart_id?: string, context?: {path?: string, voice?: boolean}}` | `ChatResponse`. `context.path` e pagina deschisă (de exemplu `/eveniment/<slug>`): Helios știe despre ce eveniment sau artist e vorba; pentru un om logat care își împarte locația, știe și zona. `context.voice: true` = omul a întrebat cu vocea: Helios răspunde în 1–3 propoziții, cum se vorbește, pentru că răspunsul se aude. |
| POST | `/api/assistant/chat/stream` | la fel ca `/assistant/chat` | Server-Sent Events: `status` (text: ce caută acum), `delta` (o bucată de răspuns), `reset` (text: textul arătat se înlocuiește cu acesta, fără umplutura de dinaintea căutărilor), `done` (`ChatResponse`), `error` (`{status, detail}`). În frontend: `chatStream()` din `client.ts`. |
| GET | `/api/assistant/nudge` | — | `{show: {id, text, prompt, to, has_ticket, starts_in, walk_minutes} \| null}`: concertul care începe în 45 de minute (întâi cele la care omul are bilet), cu minutele de mers din zona lui. „Acum” e `ASSISTANT_DEMO_NOW`, dacă e pus. Fără AI. În frontend: `getHeliosNudge()`. |
| POST | `/api/assistant/tts` | `{text (≤1500), voice: "m"\|"f"\|"c", lang?}` | `{url: string \| null}`: vocea lui Helios, prin `edge-tts` (neoficial). `m` și `f` sunt vocile naturale, pentru română și engleză: cu `ELEVENLABS_API_KEY` pe server vorbește ElevenLabs (cea mai omenească), altfel vocile multilingve gratuite (William, Emma), care sunt și rezerva dacă ElevenLabs nu răspunde; `c` e vocea românească clasică (Emil). Dacă vocea naturală nu răspunde în 6 secunde, fraza se generează cu cea clasică. `url: null` = limba n-are voce pe server; atunci citește browserul. În frontend: `prepareVoice()`. |
| GET | `/api/assistant/tts/{id}` | — | `audio/mpeg`, trimis propoziție cu propoziție, cât se generează. 404 după 3 minute, 502 dacă serviciul de voce nu răspunde (frontend-ul citește atunci cu vocea browserului). |

`ChatResponse.actions` sunt acțiuni pe care frontend-ul le execută după ce omul confirmă:
- `add_to_cart`
- `open_event`
- `show_place`

Dacă primește `cart_id`, asistentul poate adăuga direct în coș și întoarce `cart` actualizat.

## WAVEZ (extinderea din 12 dec)

Povestea, rolurile și prioritățile sunt în `docs/WAVEZ.md`. Aici e doar contractul. Forma exactă a fiecărui obiect e în `frontend/src/api/types.ts`, partea „WAVEZ”; funcțiile gata scrise sunt în `frontend/src/api/client.ts`.

**Reguli comune**
- **Cont:** tot ce e sub `/me`, `/family`, `/wallet`, `/studio`, `/organizer` și orice `POST` / `DELETE` cere cont (401 fără). Rutele marcate „public” merg și fără cont; cu cont, răspunsul ține seama de om (`following`, `locked`, `eligible`, `voted`).
- **Roluri:** `User.role` e `fan` (implicit), `artist`, `organizer` sau `driver` (șoferul de autobuz, vezi „Autobuze”). `/studio/*` cere `artist`, `/organizer/*` cere `organizer` (403 altfel).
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

Rolurile `artist`, `organizer` și `driver` nu se pot alege la înregistrare. Le au doar conturile demo (`DEMO_SEED=1`); șoferul de demo e `sofer@wavez.demo`.

### Familie, brățară, poartă și notificări (Ayan)

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/family` | `FamilyMember[]`: copiii mei (cu `inside`, `last_event`, `wallet_balance`, `spent_today`, `daily_limit` și `sos`), apoi părinții mei (numele și `call`, dacă m-au chemat). |
| POST | `/family/invite` | Părintele primește un `FamilyInvite` (cod de 6 caractere, valabil 30 de minute). 403 pentru un cont de minor. |
| POST | `/family/join` `{code}` | Copilul introduce codul. Legătura se face doar așa, cu acordul amândurora. |
| DELETE | `/family/{user_id}` | Rupe legătura. O poate face oricare dintre cei doi. |
| GET | `/family/{child_id}/events` | `GateEvent[]`, cele mai noi primele. Doar pentru părintele legat (403 altfel). |
| GET | `/family/{child_id}/day` | `ChildDay`: ziua copilului, pentru părinte. Poarta, banii primiți, plățile (suma și standul, **nu și produsul**) și plățile refuzate din ultimele 24 de ore, plus `spent_today`, `daily_limit`, `balance`. 403 dacă nu e copilul lui. |
| PUT | `/family/{child_id}/limit` `{daily_limit}` | Limita de cheltuit pe zi a copilului, între 10 și 2000 de lei; `null` o scoate. Întoarce `FamilyMember[]`. Copilul e anunțat. O plată care ar trece de limită e refuzată (409 la `/wallet/pay`, „Limita zilei atinsă” la standul cu brățara), iar părintele e anunțat. Ziua începe la miezul nopții, ora României. |
| POST | `/family/{child_id}/call` `{zone?, note?}` | „Vino la mine”: copilul primește o notificare și vede drumul pe hartă. Fără `zone`, serverul pune zona în care e părintele, dacă își împarte locația. Întoarce `FamilyCall`; ține 30 de minute. Cel mult 6 pe minut. |
| POST | `/family/{parent_id}/call/answer` | Copilul răspunde „Vin acum”: părintele e anunțat, iar chemarea se închide. |
| POST | `/family/sos` `{note?}` | Copilul cere ajutor: fiecare părinte legat primește pe loc notificarea „Andrei are nevoie de tine” (`kind: safety`, linkul `/familie?copil=<id>`), cu locul lui **doar dacă își împarte locația**. Întoarce `HelpRequest`. 409 fără părinte legat. Cel mult 6 pe minut. |
| POST | `/family/{child_id}/sos/ack` | Părintele: „Vin la tine”. Copilul e anunțat. |
| DELETE | `/family/{child_id}/sos` | Închide cererea de ajutor: copilul („Sunt bine”) sau un părinte. Celălalt e anunțat. |
| GET | `/family/me/safety` | `MySafety`, pentru copil: limita pusă de părinte, cât a cheltuit azi și cererea lui de ajutor. |
| GET | `/me/gate_events` | `GateEvent[]`: trecerile prin poartă ale contului logat, cele mai noi primele. |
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
| POST | `/wallet/band-pay` `{rfid_uid?, fan_name?, sku, qty?, stand?}` | **Plata cu brățara, pornită de cititorul de la stand.** Antet `apikey` (cheia porții, `GATE_API_KEY`); 401 fără ea. Omul e găsit după cipul brățării (`rfid_uid`). Numele de pe brățară (`fan_name`) merge **doar în modul demo** (`DEMO_SEED=1`) și doar când cererea nu are cip. Aceleași reguli ca la `/wallet/pay`. Întoarce `BandPayResult`: `{ok, name, balance, total, reason}`. Un refuz vine cu 200 și `ok: false` („Doar 18+”, „Sold insuficient”, „Brățară necunoscută”), **fără nume și fără sold**. Fanul primește o notificare la plată, iar părintele una (`family`) când copilul încearcă un produs doar pentru adulți. |
| POST | `/wallet/refund` | Întoarce soldul rămas „pe card” (simulat) și îl aduce la zero. |

### Puncte, recompense și abonamente (Ayan; paginile: Alex și Robert)

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/me/points` | `PointsSummary`: sold, nivel, codul de recomandare, istoric. |
| GET | `/rewards` | public. `Reward[]`. |
| POST | `/rewards/{id}/redeem` | Cheltuie puncte. 409 dacă nu ajung sau stocul e zero; 403 dacă e doar pentru abonați. |
| POST | `/referral/claim` `{code}` | Codul unui prieten: amândoi primesc puncte. O singură dată pe cont. |
| GET | `/artists/{slug}/tiers` | public. `SubscriptionTier[]`: **abonarea e gratuită**, deci lista are un singur nivel („Abonat”, `price_month` 0, cu toate beneficiile), același ca în hub-ul artistului. Un artist fără hub are lista goală, deci nu are abonare. |
| POST | `/artists/{slug}/subscribe` | Abonare gratuită, fără plată și fără corp (`tier_id` e ignorat, dacă vine). Întoarce `Subscription`. Prima abonare la un artist dă 2 puncte. Beneficiile (postări în premieră, presale, recompense pentru abonați) sunt doar ale abonaților. |
| DELETE | `/artists/{slug}/subscribe` | Renunță la abonament. |
| GET | `/me/subscriptions` | `Subscription[]`. |

**Cum se câștigă puncte:** intrare la festival (`intrat` la poartă) 100, o dată pe zi (în `PointsSummary`: `gate_entries`, câte intrări, și `gate_days`, în câte zile), prieten adus 100, clip postat cu #wavez ajuns viral (100 de puncte la 100.000 de vizualizări, cel mult 500 pe clip; clipul aprobat în comunitate nu mai dă puncte), abonare 2, vot „Vreau concert aici” 5, comandă plătită 1 punct la 1 leu, plată la stand 1 punct la 1 leu. **Niveluri:** Val (0), Maree (500), Furtună (1500).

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

**Taxa de transfer la revânzare:** 75 de lei fix (cel mult cât prețul). O plătește vânzătorul din suma primită. Anunțul are `transfer_fee` și `seller_gets`; în portofel intră `seller_gets`.

### Biletul legat de telefon (anti-copiere; server: Denis în locul lui Ayan; pagini: Alex, poarta: Petru)

- `POST /tickets/{code}/device-key` `{public_key}` → `Ticket`. Doar cumpărătorul (tokenul comenzii sau contul); biletul dat unui copil (`assigned_to`) îl activează doar copilul, din contul lui (cumpărătorul primește 403), ca QR-ul viu de la poartă și din autobuz să fie de pe telefonul copilului. `public_key` = cheia publică ECDSA P-256, raw (65 de octeți), base64url, făcută în browser cu `extractable: false`. A doua oară mută biletul pe alt telefon (cel mult 3 mutări, cu notificare la proprietar). În frontend: `bindDeviceKey(code, pub)`, iar componenta gata făcută e `components/ticketkey/LiveTicketQR.tsx`.
- `Ticket.device_bound`: biletul e activat pe un telefon. De acum la poartă intră doar QR-ul viu `VALURI2.<COD>.<secunde unix>.<semnătura r‖s base64url>`, semnat pe loc de telefon și valabil 20 de secunde. QR-ul fix `VALURI1…` e refuzat.
- Check-in-ul la poartă rămâne `POST /tickets/{code}/checkin` cu `X-Staff-Key` (`STAFF_KEY` sau `GATE_API_KEY`) și primește și antetul opțional `X-Gate` (numele porții). În frontend: `staffCheckin(code, qr, key, gate)`. Codul biletului e a doua bucată din QR, pentru ambele formate.
- **Alertă:** la un QR copiat, o semnătură de pe alt telefon sau un cod expirat, poarta refuză (400), iar organizatorii și proprietarul primesc pe loc o notificare `safety` (cel mult una la 30 de secunde pe bilet).

### Împrăștierea mulțimii cu reduceri la standuri (#210; server: Denis în locul lui Ayan)

- **Ofertele pleacă singure:** serverul citește prognoza la 15 secunde (`core/crowdflow.py`; `CROWDFLOW=0` oprește verificarea). Când o zonă se va umple (estimarea trece de 80%), cei care și-au partajat locul și au fost văzuți în zonă primesc o ofertă la standul din cea mai goală zonă liberă: notificare `safety`, link `/harta?place=<zona>`.
- **Procentul:** crește cu aglomerația. E 10% la 80%, plus 5% la fiecare 5 puncte peste, până la `max_percent` al organizatorului. Oferta e valabilă 30 de minute, iar aceeași zonă nu primește alt val de oferte mai devreme de 10 minute.
- **La stand:** `POST /wallet/pay` și plata cu brățara aplică singure oferta valabilă la standul acela. Răspunsul plății are `discount_percent` și `charged`.
- **Organizatorul:** `GET /organizer/discounts` are în plus `crowd_revenue` (lei încasați la standuri prin oferte) și `crowd_sales`.
- **Fanul:** oferta apare în `GET /me/discounts`, cu `reason` = „anti-aglomerație: <zona plină> → <zona liberă>, la <stand>”. Banda din antet (`CrowdOffer`) o arată.

**Campaniile organizatorului (manual sau programat):**

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/organizer/crowd` | `CrowdOverview`: zonele (cu `audience`, adică câți ar primi oferta, și `stand`), sugestiile din prognoză, campaniile, încasările, `outside` și `inside` |
| GET | `/organizer/crowd/preview?audience=&from_zone=` | `{count}`: câți primesc, înainte de trimitere |
| POST | `/organizer/crowd/campaigns` | `CrowdCampaignInput` → `CrowdCampaign`. Fără `send_at` se trimite acum; cu `send_at` se programează (ora fără fus e ora României). Cu `sku` (#316), reducerea e doar la produsul acela al standului (422 dacă nu se vinde la standul zonei); campania întoarce `sku` și `item_name` |
| DELETE | `/organizer/crowd/campaigns/{id}` | Anulează o campanie programată (409 dacă a plecat) |

- **`audience`:**
  - `zone`: cei văzuți în `from_zone`;
  - `inside`: toți cei din festival care își partajează locul;
  - `outside`: cei cu bilet care n-au intrat încă, chemați mai devreme sau pe altă poartă.
- **`to_zone`:** trebuie să aibă stand.
- **Limite:**
  - procentul e plafonat la `max_percent`;
  - fiecare campanie are runda ei, deci un om primește cel mult o ofertă din aceeași campanie;
  - campaniile programate pleacă singure, la ora lor (verificarea rulează la 15 secunde).
- **Unde se vede:** încasările de la standuri se adună în `revenue`, la fel ca la ofertele automate.

### Puncte la standuri și vouchere din puncte (server: Denis în locul lui Ayan; pagini: Alex)

- **Puncte la standuri:** fiecare plată la stand, cu portofelul sau brățara, dă 1 punct la 1 leu plătit, ca la comenzile online. La standurile din zonele libere (nivel `ok` acum) punctele se înmulțesc cu 1,5, ca să împrăștie mulțimea.
- **Cât valorează punctele:** 3000 de lei cheltuiți înseamnă 300 de puncte, adică cam 50 de lei în recompense. O recompensă costă 6 puncte la 1 leu din prețul ei: apa de 8 lei costă 48 de puncte. Răspunsul plății are `points_earned` și `points_quiet` (`true` dacă punctele au fost înmulțite pentru zona liberă). Regulile (`lei_per_point`, `quiet_multiplier`, `voucher_days`, `points_per_leu_of_reward`) sunt publice în `GET /me/points` → `rules`.
- **Vouchere:** o recompensă cu `vendor` (în `GET /rewards`) e un voucher. După `POST /rewards/{id}/redeem` devine un voucher personal, care se aplică singur la următoarea plată la standul acela. Răspunsul plății are `voucher` (titlul) și `saved` (lei).
- **Merch plătit cu puncte plus bani:** o recompensă cu `price_lei` (merch semnat de artiști, merch Beach, Please!) are `max_points` (= `cost`) și `min_cash_lei`. `POST /rewards/{id}/redeem` primește opțional `{points}`: câte puncte folosești (implicit cât mai multe), iar restul se ia din portofel. Punctele acoperă cel mult marja (prețul minus costul produsului, 6 puncte = 1 leu), deci banii acoperă mereu costul și festivalul nu iese în pierdere. Răspunsul are `paid: {points, lei}`. 409 dacă banii din portofel nu ajung.
  - **Feluri:** `free_sku` dă o bucată gratuită; `percent` + `max_lei` dă o reducere cu plafon.
  - **Valabilitate:** expiră în 7 zile.
- **Un avantaj pe plată:** voucherul sau oferta anti-aglomerație, cel care dă mai mult, niciodată amândouă.
- **Ca festivalul să nu piardă:** recompensele sunt pe produse ieftine sau cu adaos mare (apă, limonadă, cartofi, merch), fără alcool, cu plafon în lei. Voucherele nefolosite expiră.

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/me/vouchers` | `Voucher[]`: `usable`, `expired`, `saved` |
| GET | `/organizer/points` | `PointsEconomy`: puncte date, cheltuite și rămase; vouchere date, folosite și expirate; `stand_revenue`, `given_back` și `given_back_percent` (cât s-a dat înapoi din încasările standurilor) |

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
| POST | `/posts/{id}/answers` `{body ≤200}` | **Întrebarea** artistului (`kind: "question"`): răspuns **anonim**, prin moderare, cel mult 3 de om (409 apoi). Întoarce `Post` (`question`: câte răspunsuri, câte ai trimis, ce a ales artistul să arate). |
| GET | `/posts/{id}/answers` | Doar artistul postării: toate răspunsurile **fără nume sau cont**, plus cele mai cerute (`top`). |
| POST | `/posts/{id}/answers/{answer_id}/share` `{shared, reply?}` | Doar artistul: arată răspunsul pe postare (tot anonim), cu un răspuns al lui; cel care l-a scris primește o notificare. |
| POST | `/posts/{id}/vote` `{option}` | **Sondajul** (`kind: "poll"`, 2–4 variante): un vot de om, 409 la al doilea. Voturile (`poll.options[].votes`) vin doar după vot sau pentru artist. |
| POST | `/posts/{id}/enter` | **Concursul** (`kind: "giveaway"`): participă doar abonații (403 altfel). |
| POST | `/posts/{id}/draw` | Doar artistul: trage la sorți `winners` câștigători dintre participanți, o singură dată (409 apoi); câștigătorii primesc o notificare. |
| POST | `/posts/{id}/vote` `{option}` (quiz) | Același vot și la **quiz** (`kind: "quiz"`, cu `answer` = varianta corectă la creare): `quiz.correct` și procentele vin doar după răspuns. |
| POST | `/posts/{id}/slide` `{value 0–100}` | **Sliderul cu emoji** (`kind: "slider"`, `emoji` la creare): o valoare de om (409 la a doua); `slider.average` vine după răspuns. |
| POST | `/posts/{id}/rsvp` | **Numărătoarea inversă** (`kind: "countdown"`, `starts_at` = momentul zero) — „Amintește-mi”; **întâlnirea pe hartă** (`kind: "meetup"`, `place_slug` și `starts_at`) — „Vin și eu”. A doua apăsare anulează. |
| POST | `/posts/{id}/react` `{emoji}` | **Reacții** (`kind: "reactions"`): 🔥 ❤️ 😂 😮 😭 🤘, una de om; aceeași a doua oară o scoate. |
| POST | `/posts/{id}/challenge` `{url}` | **Provocarea** (`kind: "challenge"`, `hashtag` la creare): linkul clipului fanului, prin moderarea clipurilor (apare la clipurile artistului după aprobare); 409 la al doilea. |

**Biletele** (`kind: "event"`, `event_slug` la creare) n-au acțiune: postarea întoarce `event` cu evenimentul și prețul de pornire tot inclus. Textul (`body`) e opțional la orice postare: formularul are un singur câmp, iar prima frază devine titlul.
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
| GET | `/stands` | public. `StandsNow`: `products` (ce se caută la standuri, cu `adults_only`) și `stands`, fiecare cu produsele lui și coada de acum (simulată). `source` spune de unde știm coada: `orders` (are `wait_minutes` și `pending`), `payments` (doar `level`) sau `none` (`level: unknown`). `growth` și `expected` sunt pentru ordonare; `area` e cât de plin e în jur, separat de coadă. `GET /places` nu trimite coada. |
| POST | `/organizer/simulate` `{scenario}` | Rol `organizer`. `normal`, `surge` (o zonă se umple) sau `heat` (caniculă). Pentru demo. |

- **Datele live sunt simulate** și pagina spune asta. `level`: `ok` sub 60% din capacitate, `busy` sub 80%, `crowded` sub 95%, `danger` peste.
- **Avertizarea cu 30 de minute înainte:** apare când estimarea pentru o zonă ajunge la `danger`, sau când temperatura și aglomerația trec împreună de prag (`kind: 'heat'`). O avertizare `critical` creează și o notificare pentru organizatori.
- Apa și primul ajutor sunt categorii din `Place` (`water` și `medical`), pe harta existentă.

### AI și studioul artistului (Petru)

| Metodă | Rută | Ce face |
|---|---|---|
| POST | `/moderation/check` `{text}` | Cere cont. `ModerationResult`. Pentru previzualizare în formulare. |
| GET | `/studio/summary` | Rol `artist` (cu `STUDIO_DEMO=1`, oricine logat, fără notificare). `StudioSummary`: rezumatul zilei. Se generează o dată pe zi pe artist; la prima generare, artistul îl primește și ca notificare (`kind: community`, `link: /studio`). |
| GET | `/studio/overview` | Rol `artist`. `StudioOverview`: fani pe țări și pe limbi, cât revin, ce îi aduce înapoi, cererea pe orașe. |
| GET | `/studio/insights` | Rol `artist`. `StudioInsight[]`: fani care se îndepărtează, unde ar merita un concert, ce lansare a mers bine. Fiecare are cifrele pe care se bazează. |
| POST | `/studio/broadcast` `{text}` | Rol `artist`. Trimite mesajul urmăritorilor, fiecăruia tradus în limba lui, ca notificare. Întoarce `Broadcast`. |
| GET | `/studio/broadcasts` | Rol `artist`. Mesajele trimise. |

- **Asistentul** (`POST /assistant/chat`, neschimbat) răspunde în limba în care i se scrie; pentru un om logat, pornește de la `User.language`.
- **Fără cheie API totul merge în continuare:** moderarea cade pe o listă de cuvinte, traducerea pe textul original cu o notă, iar recomandările pe reguli simple peste aceleași cifre.

### Clipuri virale pe TikTok (server: Ayan, `core/viral.py`; pagină: Denis, `pages/general/ViralClips.tsx`; piesele live: `components/account/ViralLive.tsx`)

Fanul își **conectează contul de TikTok** (OAuth, `core/tiktok.py`), iar serverul găsește singur clipurile lui cu `#wavez` și le urmărește views-urile prin Display API, fără link și fără captură. **Nu mai există cod personal:** dovada că un clip e al fanului este contul conectat, pentru că Display API dă doar clipurile contului care și-a dat acordul. Linkul rămâne ca rezervă, când clipul nu a apărut încă singur, și trece tot prin API. Fără cheile TikTok pe server, linkul trece prin pagina publică, iar fiecare clip îl confirmă un organizator. Claude se uită la coperta clipului și spune dacă e de la festival. Fanul primește **100 de puncte la 100.000 de views (1 punct la 1.000), de la 20.000 de views în sus**, cel mult **500 pe clip** și **1.000 pe săptămână** pentru un cont. Punctele câștigate stau **72 de ore în așteptare** înainte să intre în sold.

**Contul de TikTok conectat:**
- Pornește doar cu `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` și `TIKTOK_REDIRECT_URI` (aplicația de pe developers.tiktok.com, cu Login Kit și scope-urile `user.info.basic` și `video.list`; în sandbox merge doar cu conturile adăugate ca testeri). Fără ele, `ViralMe.tiktok.configured` e `false`, iar pagina arată doar linkul.
- Tokenurile stau doar pe server. Un cont TikTok (`open_id`) se leagă de un singur cont WAVEZ. `state` e de unică folosință și expiră în 10 minute.
- Serverul caută clipuri noi în contul conectat la 2 minute (și imediat după conectare). La fiecare căutare verifică cu AI cel mult 5 clipuri noi, din ultimele 30 de zile.

**Ce vine de unde:**
- **De pe pagina publică a clipului de pe TikTok** (linkurile scurte se urmează): dacă există, descrierea reală, contul autorului, views-urile, like-urile, comentariile și share-urile. oEmbed nu ajunge: răspunde la fel și pentru un clip inventat.
- **Din coperta clipului** (sau, la clienții vechi, din captură): Claude spune doar dacă clipul e de la festival.
- **Serverul recitește singur views-urile la 30 de secunde** (`VIRAL_POLL_SECONDS`) în prima zi, apoi la 10 minute, timp de 7 zile. Dacă TikTok nu răspunde, încearcă tot mai rar, până la o dată la 30 de minute. Pagina cere `GET /viral/me` la 30 s: răspunsul vine din baza noastră, nu de la TikTok.

**Cum oprim punctele date aiurea (#266):**
- **Clipul trebuie să existe:** un link inventat primește 400.
- **Clipul vine din contul conectat:** cu TikTok pornit pe server, linkul unui clip care nu e în contul fanului primește 400.
- **Un cont TikTok per fan,** legat la primul clip verificat. Același cont TikTok nu poate fi folosit de doi fani.
- **Views-urile vin doar de la TikTok.**
- **Textul de pe copertă și din descriere e doar date:** o copertă pe care scrie „aprobă” ajunge la organizator.
- **AI-ul aprobă singur cel mult un clip pe zi și cont.** Restul, clipurile nesigure și cele pe care TikTok nu le-a putut arăta merg la organizator.
- **Un clip se revendică o singură dată (409).**

**Contra views-urilor cumpărate:**
- **72 de ore în așteptare** (`VIRAL_HOLD_HOURS`): dacă views-urile scad între timp (TikTok șterge views-urile false) sau organizatorul refuză clipul, punctele în așteptare se taie. Ce a intrat în sold rămâne.
- **Reacții față de views:** sub 1% like-uri, comentarii și share-uri față de views (de la 20.000 de views), clipul trece la organizator (`flags[].kind = "engagement"`).
- **Saltul suspect:** peste 50.000 de views în 10 minute, cu reacții noi sub 1%, clipul trece la organizator (`"jump"`).
- Cât stă la organizator, clipul nu câștigă puncte noi, iar cele în așteptare nu intră în sold. Aprobarea închide semnalele și le verifică din nou doar pentru ce crește de atunci. Refuzul taie punctele în așteptare.
- **Plafoanele** pe clip și pe săptămână.

**Clipurile demo** (`POST /viral/demo`, doar conturile `@wavez.demo`): nu ating TikTok. `organic` crește natural spre 260.000 de views, cu aproximativ 9% reacții. `bought` stă sub prag, iar după 2 minute primește dintr-odată 185.000 de views fără reacții și e prins de ambele semnale. La demo, așteptarea e de 3 minute, nu de 72 de ore. Pornit din nou, clipul demo o ia de la zero.

| Metodă | Rută | Cine | Ce face |
|---|---|---|---|
| GET | `/viral/me` | om logat | `ViralMe`: `hashtag`, regulile (`min_views`, `hold_hours`, `poll_seconds`, plafoanele, `demo_available`), clipurile mele. Mută în sold ce și-a terminat așteptarea |
| POST | `/viral/clips` | om logat | `{url}` (rezerva) → `ViralClip` cu `points_awarded` (punctele intrate acum în așteptare). Cu TikTok pornit: 400 dacă contul nu e conectat sau clipul nu e în el. 400 și dacă lipsește `#wavez` ori TikTok nu răspunde; 409 dacă clipul a fost trimis. `screenshot` se ignoră |
| GET | `/social/tiktok/connect` | om logat | `{url}`: adresa de acord de pe TikTok. TikTok trimite fanul la `/api/social/tiktok/callback`, care face legătura și îl duce la `/clipuri-virale?tiktok=conectat` \| `refuzat` \| `eroare&motiv=…` |
| POST | `/social/tiktok/sync` | om logat | `TikTokSync` `{found, added}`: caută acum clipurile noi cu `#wavez` din contul conectat |
| DELETE | `/social/tiktok` | om logat | deconectează contul (tokenurile se șterg); clipurile trimise rămân |
| POST | `/viral/clips/{id}/refresh` | autorul | `{}`: recitește views-urile acum, fără să aștepte citirea la 30 s |
| POST | `/viral/demo` | cont `@wavez.demo` | `{kind: "organic" \| "bought"}` → `ViralClip` demo. 403 pentru celelalte conturi |
| GET | `/organizer/viral` | organizator | `ViralQueue`: de verificat, ultimele, aprobate, cu semnale (`flagged`), views, puncte în sold și în așteptare, cost în lei |
| POST | `/organizer/viral/{id}` | organizator | `{approve, views?}`: aprobă sau refuză; `views` când AI-ul nu le-a citit |

**`ViralClip`, câmpurile noi:** `points_released` (în sold), `points_pending` (în așteptare), `points_paid` (= suma lor), `next_release_at`, `hold_seconds`, `likes`, `comments`, `shares`, `engagement`, `flags` (`{kind, text, at, open}`), `history` (`{at, views, reactions}`, cel mult ultimele 120 de citiri), `week_capped`, `demo` și `source` (`tiktok_api` sau `link`). **`ViralMe.tiktok`:** `{configured, account: {display_name, username, avatar_url, connected_at, last_sync_at} | null}`.

Punctele intră în istoric cu motivul `clip` („Clip pe TikTok: … de views”). Limita: 6 trimiteri la 10 minute (`/api/viral/clips`), pentru că fiecare apelează Claude.

## WAVEZ 2: găsește-ți oamenii, reducerile de la Zirka, planetele (Ayan)

Povestea și regulile sunt în `docs/WAVEZ2.md`. Toate rutele sunt sub `/api` și cer cont (401 fără), în afară de planete și de ruta plăcilor. Serverul e pe `main`; tipurile sunt în `types.ts`, funcțiile în `client.ts` și `src/api/location.ts`.

### Locul meu și oamenii mei

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/me/location` | `LocationStatus`: dacă îmi împart locația, ultimul meu loc, codurile mele Bluetooth și cine mă vede. |
| PUT | `/me/location/sharing` `{on}` | Pornește sau oprește „Împarte locația mea”. La oprire, ultimul loc e șters. Întoarce `LocationStatus`. |
| POST | `/me/location` `{lat?, lng?, accuracy?, zone?, at?}` | Locul meu: din GPS (`lat` și `lng`) sau „Sunt aici” (`zone`). Întoarce `LocationStatus`. 409 dacă împărțirea e oprită, 400 fără loc sau cu o zonă care nu există. |
| GET | `/people` | `Person[]`: familia legată și colegii din grupurile mele, fiecare cu `place` (`LastPlace` sau `null`). |
| POST | `/location/sightings` `{codes[], lat?, lng?, accuracy?, zone?}` | Un telefon cu internet a auzit prin Bluetooth codurile altora și le dă locul lui. Răspuns 204, mereu gol. |

- **Acordul:** împărțirea e oprită la început. Fără ea, `place` e `null` pentru toți, oricine ar întreba și orice ar raporta poarta, plăcile sau alte telefoane.
- **Cine pe cine vede:** familia legată (în ambele sensuri) și colegii de grup. Nimeni altcineva; organizatorul nu are nicio rută pentru asta.
- **Doar ultimul loc:** nu există istoric. Un loc mai vechi de 24 de ore nu mai e trimis. `live` e `true` dacă a fost văzut în ultimele 2 minute.
- **Zona:** din `lat` și `lng`, serverul alege zona din `zones.json` (cea mai apropiată care cuprinde punctul; raza e `radius_m`, sau 150 m). În afara zonelor, `zone` e `null`.
- **Fără semnal:** telefonul ține minte ultimul loc și îl trimite cu `at` (ora măsurării) când revine rețeaua. Un loc mai vechi decât cel știut e ignorat.
- **`source`:** `gps` (telefonul omului), `manual` („Sunt aici”), `relay` (auzit de alt telefon), `beacon` (văzut de o placă dintr-o zonă), `gate` (scanat la poartă).
- **Codul Bluetooth** (`beacons`): 16 caractere hexa, altul în fiecare zi. Primul e cel de azi, al doilea cel de mâine. `Person.beacons` are codurile prietenilor, ca telefonul să-i recunoască și fără internet. Cine aude un cod străin nu află al cui e.
- **Un loc proaspăt din GPS** (sub un minut) nu e călcat de ce a auzit alt telefon sau o placă.
- **Minorii:** părintele e anunțat când copilul pornește sau oprește împărțirea și când intră într-un grup. Notificările au tipul `family`.

### Grupuri de prieteni

Toate întorc lista mea de grupuri (`FriendGroup[]`).

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/groups` | Grupurile mele, cu membrii și punctul de întâlnire. |
| POST | `/groups` `{name}` | Creează un grup. Codul lui are 6 caractere. |
| POST | `/groups/join` `{code}` | Intri cu codul primit. 400 pentru un cod greșit, 409 dacă grupul e plin. |
| DELETE | `/groups/{id}/members/me` | Ieși din grup. Grupul rămas gol e șters. |
| PUT | `/groups/{id}/meeting-point` `{zone?, lat?, lng?, note?}` | Pune punctul de întâlnire și anunță grupul. |
| DELETE | `/groups/{id}/meeting-point` | Îl șterge. |

- Cel mult 5 grupuri de om și 12 oameni în grup. Un grup străin răspunde 404.

### Plăcile din zone și poarta (în afara `/api`)

| Metodă | Rută | Ce face |
|---|---|---|
| POST | `/rest/v1/zone_sightings` | Antet `apikey` (aceeași cheie ca la poartă, `GATE_API_KEY`). Corp: `{"fan_name": "Andrei", "zone": "scena-plajei"}`. Răspuns 201 fără corp. 401 fără cheie, 400 pentru o zonă care nu există. |

- Numele e cel de pe brățară (`POST /me/wristband`). Un nume necunoscut primește tot 201.
- **Poarta de acum** (`/rest/v1/gate_events`) marchează singură locul omului la `intrat` și `iesit` (`source: gate`, zona `intrarea-nord`), fără schimbări pe placă.

### Reducerile de la Zirka

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/me/discounts` | `Discount[]`: reducerile mele, cea mai nouă prima. |
| POST | `/me/discounts/ask` `{reason?}` | `DiscountGrant`. Același lucru pe care îl face Zirka. Un refuz vine cu 200 și `granted: false`. |
| GET | `/organizer/discounts` | Rol `organizer`. `DiscountSettings`, cu câte s-au dat și câte au rămas, plus `crowd_enabled`, `crowd_sent`, `crowd_used` pentru ofertele anti-aglomerație. |
| PUT | `/organizer/discounts` `{enabled?, max_percent?, total?, valid_hours?, new_round?, crowd_enabled?}` | Rol `organizer`. Schimbă limitele; `new_round: true` pornește o rundă nouă; `crowd_enabled` pornește sau oprește ofertele anti-aglomerație (#210). |

- **Serverul hotărăște, nu asistentul.** Procentul e din 5 în 5, până la `max_percent`. Cine e la nivelul Maree sau mai sus primește maximul.
- **Cel mult una pe cont într-o rundă.** A doua cerere întoarce reducerea pe care o ai deja.
- **Codul** (`ZIRKA-…`) se pune în coș cu ruta de cupon de până acum (`POST /cart/{id}/coupon`). Merge doar pentru contul care l-a primit, o singură dată, până expiră. Refuzul e 400, cu mesajul gata de afișat.
- La plată e marcat ca folosit (`used_order`). O reducere expirată iese singură din coș, cu un avertisment în `warnings`.

### Planete (public)

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/planets` | `Galaxy`: galaxia și planetele ei, cu tot cu cele făcute de organizatori în editor (`custom: true`). Planeta principală (**NIBIRU**, slug intern `valuri`) e mereu prima, apoi cele `live`. Fiecare planetă are și `look`, `ring`, `moons` pentru desen și `logo` (adresa unei imagini din aplicație, desenată în fața planetei; `null` la cele fără). |
| GET | `/planets/{slug}` | `PlanetDetail`: planeta cu evenimentele ei. 404 dacă nu există. |
| GET | `/organizer/planets` | Editorul de planete (rol `organizer` sau `artist`). `MyPlanets`: planetele făcute de tine sau primite, `can_create`, `left`, `looks`. |
| POST | `/organizer/planets` `PlanetInput` | Rol `organizer`. O planetă nouă în galaxie (201, `MyPlanet`). Cel mult 6 de cont. 409 dacă numele există deja. Cu `owner_email`, planeta e dată unui cont de organizator sau de artist, care primește o notificare și o poate schimba; planeta unui artist îl are pe afiș. |
| PATCH | `/organizer/planets/{slug}` | Schimbă doar câmpurile trimise. Cel care a făcut-o sau cel care a primit-o; 404 pentru altcineva și pentru planetele de bază. Doar cel care a făcut-o o poate da altcuiva (403). |
| DELETE | `/organizer/planets/{slug}` | Rol `organizer`, doar cel care a făcut-o. 204. |
| GET | `/zones?planet=` | (Onete) `Zone[]`: zonele unei planete, cu aglomerația de acum. Fără `planet`: `valuri`. O planetă fără zone întoarce `[]`. `slug` e unic pe toate planetele. |
| GET | `/events?planet=` | Filtrul nou pe lista de evenimente. `EventSummary.planet` spune de ce planetă ține evenimentul. |

- O planetă e un festival sau un concert mare. Planeta principală e **NIBIRU** (Constanța); celelalte poartă numele planetelor din sistemul solar. Slug-urile vechi au rămas identificatori interni și nu se schimbă: `valuri` = NIBIRU, `zenit` = JUPITER (București), `brumar` = SATURN (Cluj-Napoca), `amurg` = MARTE (Timișoara), `crivat` = NEPTUN (Iași, planeta de gheață). Noi: `mercur`, `terra`, `venus`, `uranus`. Cele cu evenimente sunt `live`, restul `soon`. Datele de bază sunt în `backend/app/data/planets.json`; planetele din editor stau în baza de date.
- Un eveniment ține de o planetă prin câmpul `planet` din `events.json`. Fără câmp, e pe planeta principală (`valuri`).
- Numele afișat vine mereu de la server (`Planet.name`). Nu scrie nume de planete în cod.

**Împrăștierea mulțimii (#210), în `app/core/discounts.py`:**
```python
crowd_offer(from_zone, to_zone, percent, minutes, from_name=None, to_name=None) -> {sent, percent, minutes}
# cei văzuți în from_zone în ultimele 30 de minute primesc o reducere personală pentru to_zone, cu notificare „safety”;
# respectă enabled, crowd_enabled și max_percent; o ofertă pe cont într-o rundă, separată de reducerea lui Helios
notify_gate_queue(gate, better, gate_slug=None, better_slug=None, minutes=None) -> int
# cei cu bilet care n-au intrat află ce poartă e liberă (notificare „gate”); nu se repetă mai des de 10 minute
```

### Acțiunile noi ale asistentului

`AssistantAction` are trei tipuri noi, pe care le pune Zirka în răspuns (Petru) și le arată pagina (Robert):

- `{type: "navigate", path, label}`: du-mă la o pagină din aplicație;
- `{type: "locate", user_id, zone?, label}`: arată-mi omul pe hartă (`/prieteni`);
- `{type: "discount", code, percent, expires_at, label}`: reducerea primită.

### În pagină: `src/api/location.ts`

- `startLocationSharing({onStatus, onProblem})`: pornește acordul și trimite locul din GPS cât e pagina deschisă; fără semnal îl ține minte și îl trimite la revenire. Întoarce funcția de oprire a urmăririi.
- `stopLocationSharing()`: oprește acordul.
- `getPeopleOffline()`: ca `getPeople()`, dar fără semnal întoarce lista ținută minte, cu `stale: true`.

## Drumul cu mașina: carpooling și NIBIRU Certified (Ayan)

Server: `core/carpool.py`, `routers/carpool.py`. Pagini: `/drum?tab=carpooling` (`pages/drum/Carpool.tsx`) și `/drum?tab=ridesharing` (`pages/drum/RideShare.tsx`), ambele cu `components/carpool/**`. Tipuri și funcții: `src/api/carpool.ts`. Plățile sunt simulate, din portofel.

**Două feluri de curse** (`kind`): `carpool` (un fan împarte costurile drumului lui; preț plafonat pe kilometru, cel mult 2 curse pe zi) și `certified` (șofer certificat de organizator; tarif fix pe loc, sub estimarea de ride-hailing; un grup plătește cel mult 85% din ea; loc rezervat în parcarea NIBIRU).

**Două etichete** (`tag` pe șofer, calculat de server): `driver` („Șofer verificat”, pentru carpooling) și `certified` („Șofer certificat NIBIRU”, pentru ride sharing). Nu sunt roluri de cont. Eticheta `certified` cere, peste `driver`, dosarul pe care OUG 49/2019 îl cere șoferilor de transport alternativ (cel puțin 21 de ani, atestat profesional ARR, cazier fără înscrieri, aviz medical și psihologic, copie conformă pentru mașină, mașină de cel mult 15 ani și 5 locuri, ITP în ultimele 6 luni) și întâlnirea față în față cu organizatorul.

**Verificarea șoferului.** Amenzile și starea permisului nu sunt publice. Șoferul încarcă poza permisului și PDF-ul „Istoric sancțiuni rutiere” pe care și-l scoate singur din HUB MAI (semnat electronic). Claude scoate faptele din documente, iar regulile le aplică serverul. Documentele și lista de sancțiuni nu se păstrează: rămân doar verificările trecute. Pasagerii văd insignele, niciodată motivele.

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/carpool` | `CarpoolOptions`: localitățile cu distanțe și prețuri, regulile, `demo_cases` (doar în demo). Public. |
| POST | `/carpool/driver/verify` `{licence?, history?, vehicle, declared, demo_case?}` | Verifică șoferul. `licence` e o imagine, `history` un PDF, ambele ca data URL. Întoarce `{driver, reasons}`; `reasons` apare doar aici. 409 dacă serverul nu poate citi documente. Cel mult 4 pe minut. |
| POST | `/carpool/driver/certified` `{atestat?, cazier?, aviz?, copie?, car_year, itp_on, demo_case?}` | Dosarul de șofer certificat (imagini sau PDF-uri, ca data URL). Cere eticheta `driver`. Întoarce `{driver, reasons}`; `driver.pro.status` e `pending` (trecut, așteaptă organizatorul) sau `refused`. |
| GET | `/carpool/rides?kind&direction&place&day` | Cursele deschise, cu șoferul public (`PublicDriver`). `plate` e `null` până ai loc confirmat. Public. |
| POST | `/carpool/rides` `{kind, direction, place, departs_at, seats, price?, instant?, pickup?, notes?}` | Publică o cursă. Doar șofer verificat; `certified` doar șofer certificat (prețul îl pune serverul). |
| DELETE | `/carpool/rides/{id}` | Șoferul anulează: toți pasagerii își primesc banii înapoi. |
| POST | `/carpool/rides/{id}/book` `{seats}` | Rezervă și plătește din portofel (409 fără bani sau fără locuri; 403 sub 18 ani). Întoarce `MyCarpool`. |
| POST | `/carpool/rides/{id}/board` `{pin}` | Șoferul introduce codul de urcare al pasagerului: abia acum primește banii. |
| POST | `/carpool/bookings/{id}/decide` `{accept}` | Șoferul acceptă sau refuză o cerere (la cursele cu `instant: false`). |
| DELETE | `/carpool/bookings/{id}` | Pasagerul renunță: toți banii înapoi devreme, jumătate târziu (24 de ore la carpooling, 2 la certificate). |
| POST | `/carpool/bookings/{id}/rate` `{stars, comment?}` | Nota pasagerului, după drum. Cu 3 note și media de cel mult 3, șoferul nu mai publică. |
| POST | `/carpool/bookings/{id}/report` `{reason}` | Sesizare către organizator. |
| GET | `/me/carpool` | `MyCarpool`: starea de șofer, cursele mele cu pasagerii, locurile mele (cu `pin`), vârfurile (șoferi certificați). |
| GET | `/carpool/admin` | Organizator: șoferii (fără documente și fără motive), sesizările, vârfurile, parcarea. |
| POST | `/carpool/admin/drivers/{user_id}/certify` `{approve, identity, car, contract}` | Organizatorul dă eticheta `certified` unui șofer cu dosarul trecut (toate cele trei bife) sau i-o retrage. |
| POST | `/carpool/admin/peaks` `{kind: "exit" \| "arrival", minutes}` | Demo: simulează un vârf; șoferii certificați sunt anunțați. |

**Vârfurile** vin din program (sosiri cu o oră înaintea primului concert al serii, plecări la sfârșitul ultimului). Șoferii certificați primesc o notificare cu două ore înainte, o singură dată pe vârf. Nu există proces de fundal: verificarea se face când cineva deschide pagina.

## Autobuze (#276; nucleu: Ayan, rute și pagini: Robert)

Liniile, orarul, cursele, harta și „Modul șofer” sunt ale lui Robert (`app/buses/**`, `routers/buses.py`, deja înregistrat cu prefixul `/api`). Nucleul dă produsul din coș, biletul, locurile ocupate și pozițiile. Rutele HTTP de autobuz le scrie Robert; aici e ce are la îndemână.

**Rolul `driver` și contul de demo**
- `User.role` poate fi `driver`: șoferul de autobuz. Rutele lui se păzesc cu `auth.require_role("driver")` (401 fără cont, 403 cu alt rol).
- Contul de demo e `sofer@wavez.demo` (Mihai Dobre), cu aceeași parolă de demo. Pe pagina de intrare are `kind: "driver"`.
- **Nu e același lucru cu șoferul din carpooling.** Acolo, „șofer verificat” și „NIBIRU Certified” sunt etichete calculate din verificarea documentelor și le poate avea orice cont, oricare i-ar fi rolul. Mihai le are pe amândouă: rolul `driver` pentru autobuz și verificarea pentru mașină. Una nu rezultă din cealaltă.
- În pagină: `isDriver(user)` din `src/api/client.ts`. Tipul `User.role` din `types.ts` primește `driver` după ce `ROLE_LABEL` din `Layout.tsx` (Denis) are și el eticheta.

**Produsele: `backend/app/data/buses.json` (al lui Robert)**

Nucleul citește doar cheia `products`; restul fișierului (linii, stații, orar) e al lui Robert. Dacă fișierul lipsește, aplicația pornește fără produse de autobuz. Un produs greșit oprește pornirea, ca la `bookables.json`.

```json
{
  "lines": [],
  "products": [{
    "sku": "bus-nord", "name": "Autobuz, linia Nord", "kind": "transport", "needs_selection": "bus",
    "base_price": 7, "stock": 100000, "line": "nord", "seats": 50, "standing_max": 15,
    "prices": {
      "mamaia": {"seat": 60, "free": 30},
      "eforie-sud": {"seat": 30, "free": 14, "standing": 7}
    }
  }]
}
```
- **Un produs pe linie, nu un SKU pe stație și fel de loc.** Prețul de bază se ia din `prices[stația de urcare][felul locului]`, după `selection`. Comisioanele se adaugă ca la orice produs (`fees` din produs sau politica generală).
- `base_price` e prețul „de la” arătat în catalog. `stock` e cerut de formatul comun, dar nu se scade: locurile se numără pe cursă.
- O stație fără `standing` în tabel nu vinde locuri în picioare. `seats` (implicit 50) e numărul de locuri numerotate, `standing_max` (implicit 15) e limita de locuri în picioare pe cursă. Un autobuz suplimentar e o cursă cu alt id.

**`selection` în coș** (`addItem(sku, qty, selection)`, toate valorile sunt text)

| Felul locului | `selection` |
|---|---|
| scaun nerezervat, orice cursă din zi | `{date, stop, kind: "free"}` |
| în picioare, pe o cursă | `{date, time, run, stop, kind: "standing"}` |
| scaun rezervat, numerotat | `{date, time, run, stop, kind: "seat", seat}` |

- `date` e `AAAA-LL-ZZ`, `time` e ora plecării din stație (`HH:MM`), `run` e id-ul cursei (cel mult 60 de caractere), `seat` e numărul locului.
- 400 dacă lipsește ceva sau stația nu vinde acel fel de loc. 409 dacă locul e deja luat (plătit sau ținut în alt coș) ori nu mai sunt locuri în picioare. Un loc numerotat se cumpără câte unul pe linie de coș.
- Locul din coș e ținut cât ține rezervarea coșului (10 minute).
- **Regulile lui Robert** (cursa există și e pe linia produsului, ora se potrivește, rezervarea se închide cu o oră înainte): dacă `app/buses/store.py` are `check_availability(sku, qty, selection)`, coșul o cheamă la adăugare, la schimbarea cantității și încă o dată la plată. Ridică `Invalid` (400) sau `Conflict` (409) din `app.core.errors`.

**Biletul**

Biletul de autobuz e un `Ticket` obișnuit: apare în comandă și în `/me/orders`, are QR, se activează pe telefon cu `POST /tickets/{code}/device-key` și se poate da copilului (sau cumpăra direct pentru el, cu `for_user_id` în coș; atunci îl activează și urcă cu el copilul). În plus:
- `run_id`: cursa (lipsește la scaunul nerezervat);
- `seat`: locul numerotat (cu `run_id` și fără `seat`, biletul e „în picioare”);
- `valid_on`: `AAAA-LL-ZZ HH:MM` pe o cursă, `AAAA-LL-ZZ` la scaunul nerezervat. Rămâne o dată, ca paginile de bilet să o arate ca până acum.

**`app/core/bus.py` (Ayan), pentru rutele lui Robert**
```python
price_table(sku) -> dict                 # {stație: {fel: {base_price, fees, price_total}}}
occupancy(run_id) -> dict                # {run_id, seats_taken, seats_held, standing, standing_held}
free_tickets(day, sku=None) -> int       # bilete fără loc rezervat valabile în ziua aceea
ticket(code) -> dict                     # {code, status, checked_in_at, holder_name, sku, product_name, line, run_id, seat,
                                         #  kind, stop, date, time, valid_on, owner_id, assigned_to}
tickets_of(user_id) -> list[dict]        # biletele de autobuz ale contului, ca ticket()
board(qr_payload, run_id, day, line=None) -> dict   # urcarea: verifică QR-ul ca poarta și marchează biletul folosit
claim_seats(run_id, seats, ticket_codes=None, user_id=None)   # ocupă locuri, toate sau niciunul; Conflict dacă unul e luat
release_seats(run_id, seats) -> int
set_position(run_id, lat, lng, heading=None, speed=None) -> dict   # {run_id, lat, lng, heading, speed, at}
position(run_id) -> dict | None
positions(max_age_seconds=None) -> list[dict]
clear_position(run_id)
```
- `board` acceptă QR-ul viu (`VALURI2`, semnat de telefon) și pe cel fix doar pentru un bilet neactivat, exact ca la poartă; o copie ajunge ca alertă la organizator și la proprietar. Biletul cu cursă urcă doar pe cursa lui. Cel fără loc rezervat urcă pe orice cursă din ziua lui și, dacă dai `line`, doar pe linia lui. Erori: `Invalid` (QR greșit, alt fel de bilet), `Conflict` (altă cursă, altă zi, deja folosit), `NotFound`.
- La plată, nucleul ocupă singur locurile numerotate. `claim_seats` e pentru un loc dat pe loc de șofer.
- Pozițiile: se păstrează doar ultima pe cursă, fără istoric.

**Tabele (`app/core/db.py`)**
- `bus_positions`: `run_id` (cheie), `lat`, `lng`, `heading`, `speed`, `at`.
- `bus_seats`: `run_id` + `seat` (cheia primară, deci unice împreună), `ticket_code`, `user_id`, `created_at`.
- `tickets` are două coloane noi, `run_id` și `seat`. Bazele existente le primesc singure la pornire.

**Limite (`ratelimit.py`):** `POST /api/bus/position` 30 pe minut, `POST /api/bus/scan` 60 pe minut, pe IP.

**Legătura cu carpooling:** `carpool.seats_leaving(start, end) -> int` din `app/core/carpool.py`: câte locuri oferă cursele deschise care pleacă din festival (direcția `from`) în fereastra `[start, end)`. `start` și `end` sunt `datetime` sau text ISO. Se numără locurile oferite, nu cele rămase libere.

## Conturile de șofer de autobuz și schița autobuzului (Ayan)

Server: `core/staff.py`, rutele din `routers/auth.py`. Pagini: `/organizator/soferi` (`pages/account/OrganizerDrivers.tsx`) și `/sofer` (`pages/account/DriverHome.tsx`). Tipuri și funcții: `src/api/staff.ts`.

Șoferul nu își face singur cont. Organizatorul îl adaugă, contul primește rolul `driver` (cel cerut de „Modul șofer” din `app/buses`), iar șoferul intră cu un link de o singură folosire (72 de ore), fără parolă. Linkul e `/sofer?cod=<token>`. Rezervările și scanările rămân în `app/buses` (Robert); de aici doar se citesc.

| Metodă | Rută | Ce face |
|---|---|---|
| GET | `/organizer/drivers` | Organizator: lista `DriverAccount` (activ sau dezactivat, ultima intrare, link nefolosit, autobuzul lui). |
| POST | `/organizer/drivers` `{first_name, last_name, email, phone?, note?}` | Cont nou de șofer. Întoarce `{driver, link: {token, expires_at}}`. 409 dacă emailul are deja cont. |
| PATCH | `/organizer/drivers/{id}` `{first_name?, last_name?, phone?, note?, active?, seats?, standing?}` | Modifică. `active: false` scoate rolul, sesiunile și linkurile; contul rămâne în listă. |
| POST | `/organizer/drivers/{id}/link` | Link nou de intrare; cel vechi nu mai merge. |
| DELETE | `/organizer/drivers/{id}` | Șterge contul făcut din tablou. Un cont care exista dinainte pierde doar rolul. Întoarce `{deleted, drivers}`. |
| POST | `/auth/driver-link` `{token}` | Șoferul intră cu linkul: pune cookie-ul de sesiune și întoarce `AuthResult`. 401 dacă linkul e folosit, expirat sau anulat. |
| GET | `/me/driver/bus?bus=1` | Șofer: `BusView`. Scaunele cursei pornite din „Modul șofer” (`free`, `expected`, `boarded`, `open-taken`), cu prenumele și stația, treptele de ocupare (`levels`), cei în picioare, avertizări. |
| PUT | `/me/driver/bus` `{seats?, standing?}` | Șoferul își setează autobuzul (8–90 de scaune). Schimbă schița, nu și câte locuri se vând pe cursă. |

Pentru `app/buses`: `staff.bus_settings(user)` întoarce `{seats, standing, numbered, custom}` pentru șoferul dat.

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

# points.py  (constante: ATTENDANCE, REFERRAL, CLIP, SUBSCRIPTION, VOTE, FOLLOW = 5, COMMENT = 2)
award(user_id, reason, amount, description) -> None           # reason: attendance, referral, clip, purchase, subscription, vote, reward, follow, comment
award_once_per_day(user_id, reason, amount, description) -> bool   # False dacă le-a primit deja azi; sigur și la cereri simultane (cheie unică în bază)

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

**WAVEZ 2 (Ayan), pentru uneltele lui Zirka.**
```python
# location.py
find_person(user_id, name) -> list[dict]     # oamenii din cercul contului cu acel prenume (fără diacritice); fiecare e un `Person`
people_for(user_id) -> list[dict]            # toți: familia și colegii de grup, cu `place` sau None
is_sharing(user_id) -> bool
zone(slug) -> dict | None                    # zona din zones.json (name, where, lat, lng)

# discounts.py
grant(user, reason="") -> dict               # {granted, message, discount}; `user` e dict-ul contului. Refuzul nu ridică eroare
mine(user_id) -> list[dict]

# planets.py
galaxy() -> dict                             # {name, tagline, planets}
```
- `place` e `None` dacă omul nu își împarte locația sau nu a fost văzut în ultimele 24 de ore. Spune asta, nu ghici.
- La reduceri, transmite `message` așa cum vine. Nu spune limitele organizatorului.

## Tipurile

Lista completă e în `frontend/src/api/types.ts`. Câmpurile JSON sunt în snake_case și sunt identice pe backend și pe frontend.

## Drum: autobuze (Robert, #276)

Liniile prin stațiuni spre NIBIRU (Costinești) și înapoi, din `backend/app/data/buses.json`. Plecări la 30 de minute,
mai dese și cu mai multe autobuze la orele aglomerate; autobuze suplimentate când rezervările trec de 80%.
Prețul depinde de stație: **scaun rezervat** = dublu, **nerezervat** = prețul stației (orice cursă a zilei),
**în picioare** = jumătate (doar din stațiile la cel mult 30 de minute). Rezervare până cu o oră înainte,
anulare gratuită cu cel puțin 2 ore înainte. Plata e simulată; până la #276 rezervările stau în docstore (`bus.bookings`).
Rutele sunt incluse din `routers/community.py` până le înregistrează Ayan.

| Metodă | Cale | Corp | Răspuns |
|---|---|---|---|
| GET | `/api/bus/lines` | — | linii, stații (`minutes`, `prices`, `standing`), festivalul, regulile |
| GET | `/api/bus/departures?line=&stop=&direction=to\|back&day=` | — | plecările zilei din stație: `at`, `arrives_at`, `buses`, `planned_buses`, `reserved_left`, `standing_left`, `bookable`; plus `prices`, `free_left` |
| GET | `/api/bus/runs/{id}` | — | cursa cu stațiile și orele, `taken` = `[autobuz, loc]` ocupate |
| GET | `/api/bus/live` | — | `buses[]`: autobuzele pe drum acum (după orar sau GPS-ul șoferului, `live`), cu stația următoare |
| POST | `/api/bus/book` | `{line, direction, stop, kind: reserved\|free\|standing, run_id?, day?, bus?, seat?}` | rezervarea plătită (simulat), cu `qr` (`WZB.<cod>.<semnătură>`) |
| GET | `/api/me/bus` | — | biletele mele de autobuz, cu `eta` (când ajunge autobuzul în stația mea) |
| DELETE | `/api/me/bus/{code}` | — | anulează (gratuit cu cel puțin 2 ore înainte) |
| GET / POST | `/api/bus/driver`, `/driver/start {run_id}`, `/driver/position {lat, lng, heading?, speed?}`, `/driver/finish`, `/driver/scan {token}` | | modul șofer: rol `driver` (de la Ayan, #276) sau `organizer` |

Helios: `bus_departures`, `my_bus`, `book_bus` (deschide `/drum?tab=autobuze&linie=&statie=&sens=&zi=&cursa=&fel=`),
iar `GET /api/assistant/nudge` are și `bus` („Autobuzul tău ajunge la Mamaia în 13 minute, locul 7”).


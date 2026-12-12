# WAVEZ – context complet pentru integrarea aplicației cu hardware-ul porții

> **Pentru Claude Code:** citește tot documentul și toate fișierele din `hardware/` înainte să scrii cod.
> Apoi: (1) explorează repo-ul și spune-mi ce stack folosim (framework, backend, autentificare, notificări),
> (2) propune un plan scurt, (3) **așteaptă confirmarea mea** înainte să implementezi.
> Firmware-ul plăcilor e gata și testat separat – **nu îl modifica**, cu o singură excepție: la final
> îmi spui ce valori să completez în `SUPABASE_URL` și `SUPABASE_KEY` din `FanWave_ESP32_Manager.ino`.

> **Backend-ul e al nostru, nu Supabase (12 dec).** Aplicația WAVEZ nu folosește Supabase. Backend-ul nostru
> (FastAPI) răspunde pe aceeași rută, `POST /rest/v1/gate_events`, cu antetul `apikey` verificat față de
> `GATE_API_KEY`, ca firmware-ul să rămână neschimbat. În `FanWave_ESP32_Manager.ino` se completează local,
> doar înainte de upload și niciodată în commit:
> - `SUPABASE_URL` = `https://valuri.onrender.com` (adresa site-ului);
> - `SUPABASE_KEY` = cheia porții (`GATE_API_KEY`, o dă Ayan; nu începe cu `eyJ`, deci placa nu trimite `Authorization`).
>
> Brățările, legătura părinte–copil, notificările și istoricul sunt în baza noastră de date, iar accesul e
> verificat în backend. Contractul: `docs/API_CONTRACT.md`, „Familie, brățară, poartă și notificări”.
> Supabase (Realtime, RLS, `hardware/supabase/FanWave_Supabase.sql`) a rămas doar ca **variantă veche**:
> secțiunile de mai jos care îl pomenesc descriu prototipul inițial. Fără montaj, poarta se testează din
> aplicație, pe pagina `/poarta` (simulatorul trimite exact cererea plăcii).

---

## 1. Conceptul WAVEZ

WAVEZ este locul în care artiștii se întâlnesc cu fanii lor. Azi relația fanului cu artistul se rezumă la un like și un bilet – fanul e doar un număr într-un raport, chiar dacă merge la fiecare concert. WAVEZ schimbă asta.

**Pentru fani**
- Află primii de o piesă nouă: sneak peek înainte de release, listening parties online.
- Abonament pentru fanii înfocați: conținut în premieră, merch în ediție limitată, șansa unui meet & greet sau a unei invitații la filmări.
- Puncte pentru concerte, prieteni aduși, clipuri încărcate de la show-uri – care se transformă în beneficii reale.
- Calendar unic cu toate concertele artiștilor.
- Pre-sale pentru fanii fideli înaintea boților; revânzare de bilete în aplicație la preț corect.
- Butonul „Vreau concert aici” – voturile ajung pe o hartă pentru echipa de booking.

**În ziua festivalului**
- Biletul și banii pentru băuturi în același loc; ce rămâne neconsumat se întoarce în cont.
- Rezervare loc în transportul organizat (Constanța/Mangalia) și cazare verificată.
- Hartă cu zone aglomerate, puncte de apă și prim ajutor.
- Asistent AI care răspunde în limba fanului.

**Pentru părinți (focusul prototipului hardware)**
- La un festival mare de pe litoral, aproximativ unul din cinci participanți e minor. Azi părintele are doar un acord pe hârtie.
- În WAVEZ, **contul copilului e legat de contul părintelui**. Părintele primește **notificare când copilul intră în festival și când iese**.
- Părintele poate rezerva pentru copil loc în transportul organizat.
- Comunitatea e moderată de AI; niciun cont sub 18 ani nu vede reclame la pariuri, alcool sau tutun.

**Pentru artiști și organizatori**
- Artistul își vede comunitatea (cine, din ce țări, ce îi aduce înapoi), le poate scrie cu traducere automată; AI-ul semnalează fanii pe cale să se îndepărteze, orașele unde merită un concert, lansările care au mers.
- Organizatorii au un tablou live al mulțimii și alerte din timp pentru zone periculoase sau valuri de căldură.

---

## 2. Ce face prototipul hardware

Prototipul simulează **o poartă de festival** cu două funcții:

1. **Intrarea (RFID + laser):** fanul ajunge la poartă și întrerupe o rază laser, iar LCD-ul îi cere să scaneze brățara.
   - Dacă scanează o brățară validă: intrare confirmată, iar părintele primește notificarea „X a intrat în festival”.
   - Dacă nu scanează în 8 secunde: alertă pentru organizatori, „trecere fără scanare”.
2. **Ieșirea (Bluetooth):** telefonul fanului emite un semnal BLE. Când telefonul unui fan aflat înăuntru ajunge lângă ESP32, părintele primește „X a ieșit din festival”.

În producție, ideea ar folosi brățări BLE/UHF, geofencing din aplicație, alerte de baterie și „ultima dată văzut”. Vezi secțiunea 11; acestea **nu** se implementează acum decât dacă cer explicit.

---

## 3. Arhitectura

```
 STÂLPUL 1 (cititorul)                         STÂLPUL 2 (în față)
 ┌───────────────────────────┐                ┌──────────────────────────┐
 │ Arduino UNO R3            │   fir lung     │ ATmega328P               │
 │  RC522 + LCD + fotorezist.│ ─────────────► │  laser + LED-uri + buzzer│
 │                           │ (A1 → D2, GND) │                          │
 │ ESP32 (lângă UNO)         │                └──────────────────────────┘
 │  WiFi + Bluetooth         │       laserul de pe stâlpul 2 bate în
 └───────────┬───────────────┘       fotorezistorul de pe stâlpul 1
             │ HTTPS
             ▼
   Supabase (gate_events)  ──►  Aplicația WAVEZ (Realtime / push)
   ntfy.sh (rezervă demo)  ──►  telefonul părintelui / organizatorului
```

- **UNO** este „creierul porții de intrare”. Decide accesul și **transmite** mesaje pe un singur fir (pinul A1). Nu primește nimic.
- **ATmega** doar **ascultă** și dă feedback: LED-uri și buzzer.
- **ESP32** doar **ascultă** UNO-ul, scanează Bluetooth pentru ieșire și este **singura placă cu internet**. Trimite evenimentele în Supabase și notificările pe ntfy.
- Același fir din A1 ajunge simultan la ATmega și la ESP32 (broadcast). Fiecare placă reacționează doar la mesajele care o privesc.
- Firul lung dintre stâlpi trece **pe sus** (arc de poartă) sau **pe jos**, sub bandă, ca să nu blocheze culoarul.

---

## 4. Conexiuni – pin cu pin

### 4.1 Arduino UNO R3 (stâlpul 1)

**RC522 (cititor RFID 13.56 MHz) – alimentare la 3.3V, NU 5V**

| RC522 | UNO |
|---|---|
| SDA (SS) | D10 |
| SCK | D13 |
| MOSI | D11 |
| MISO | D12 |
| RST | D9 |
| 3.3V | 3.3V |
| GND | GND |
| IRQ | neconectat |

**LCD 1602 paralel (16 pini) + potențiometru 10 kΩ pentru contrast**

| Pin LCD | Leagă la |
|---|---|
| 1 VSS | GND |
| 2 VDD | 5V |
| 3 V0 | pinul din mijloc al potențiometrului (ceilalți doi pini ai potențiometrului: 5V și GND) |
| 4 RS | D7 |
| 5 RW | GND |
| 6 E | D6 |
| 7–10 (D0–D3) | neconectați (mod 4 biți) |
| 11 D4 | D5 |
| 12 D5 | D4 |
| 13 D6 | D3 |
| 14 D7 | D2 |
| 15 A (backlight +) | 5V prin 220 Ω |
| 16 K (backlight −) | GND |

În cod: `LiquidCrystal lcd(7, 6, 5, 4, 3, 2);`

**Modul fotorezistor (LM393, ieșire digitală)**

| Modul | UNO |
|---|---|
| VCC | 5V |
| GND | GND |
| DO | A0 |
| AO | neconectat |

**Firul de mesaje (SoftwareSerial, 9600 baud)**

| UNO | Merge la |
|---|---|
| A1 (TX) | D2 la ATmega **și**, prin divizor, la GPIO16 la ESP32 |
| A2 (RX) | neconectat (rezervat de SoftwareSerial) |

5V și GND de pe UNO se duc pe șinele breadboard-ului, iar LCD-ul, potențiometrul și fotorezistorul se alimentează de acolo. RC522 se leagă separat la 3.3V.

### 4.2 ATmega328P (stâlpul 2)

| Componentă | Pin componentă | ATmega |
|---|---|---|
| Fir de la UNO | A1 (UNO) | **D2** (SoftwareSerial RX) |
| GND comun | GND (UNO) | GND – **obligatoriu** |
| Laser KY-008 | S | 5V (laser aprins permanent) |
| | − | GND |
| | pin mijloc | neconectat |
| LED verde | anod (picior lung) | D5 prin 220 Ω |
| | catod (picior scurt) | GND |
| LED roșu | anod | D4 prin 220 Ω |
| | catod | GND |
| Buzzer (pasiv în montaj; vezi `BUZZER_PASSIVE`) | + / I/O | D8 |
| | − | GND |
| | VCC (dacă e modul cu 3 pini) | 5V |
| (nefolosit) | – | D3 = TX SoftwareSerial |

Alimentarea se face prin USB **sau** printr-un al treilea fir de 5V de la UNO, niciodată prin amândouă deodată. Laserul e îndreptat exact pe fotorezistorul de pe stâlpul 1, la aceeași înălțime (aproximativ înălțimea șoldului).

### 4.3 ESP32 DevKit (lângă UNO, pe stâlpul 1)

| De la | Prin | ESP32 |
|---|---|---|
| A1 (UNO) | rezistență **1 kΩ** | **GPIO16** (Serial2 RX) |
| GPIO16 | rezistență **2 kΩ** | GND (divizor 5V → 3.3V) |
| GND (UNO) | direct | GND |
| – | – | GPIO17 (Serial2 TX) neconectat |
| – | – | GPIO2 = LED-ul de pe placă (status) |

Toate cele **trei GND-uri** (UNO, ATmega, ESP32) sunt legate între ele. ESP32 se alimentează prin USB.

---

## 5. Protocolul de mesaje (UNO → ATmega + ESP32)

Este un serial de 9600 baud, într-o singură direcție. Fiecare mesaj e o linie de text terminată cu `\n`.

| Mesaj | Când îl trimite UNO | ATmega face | ESP32 face |
|---|---|---|---|
| `WAIT` | raza a fost întreruptă și se așteaptă scanarea | LED verde clipește (max 9 s) | ignoră |
| `OK:<nume>` | brățară validă scanată, ex. `OK:Andrei` | LED verde 3 s + bip scurt | marchează fanul ÎNĂUNTRU, trimite eveniment `intrat` |
| `NO` | card necunoscut | LED roșu 3 s + bip lung | ignoră |
| `ALERT` | nu s-a scanat nimic în 8 s după întreruperea razei | LED roșu clipește + alarmă 3 s | trimite eveniment `trecere_fara_scanare` |

Pentru testare fără UNO, aceleași mesaje se pot tasta în Serial Monitor-ul ESP32 (115200, Newline).

---

## 6. Logica fiecărei plăci (rezumat din firmware)

**UNO – `FanWave_UNO_Poarta.ino`**
- Stări: `IDLE` („WAVEZ Poarta 1 / Apropie-te...”), apoi `WAITING` („Scanează brățara / Ai N secunde”), apoi `RESULT` (3 s), apoi înapoi la `IDLE`.
- `BEAM_BROKEN_LEVEL = HIGH`: lumina pe senzor = LOW, raza întreruptă = HIGH.
- `SCAN_TIMEOUT_MS = 8000`, `RESULT_SHOW_MS = 3000`.
- `PASS_GRACE_MS = 10000`: după un „Acces permis” scanat înainte de laser, trecerea prin rază în următoarele 10 s e a celui care a scanat (fără `WAIT`, fără `ALERT`).
- Lista locală `FANS[] = { {UID, nume}, ... }`. UID-ul e în hexa, cu majuscule, fără spații (ex. `A1B2C3D4`), și se vede în Serial Monitor la scanare.
- Cardurile reale (cartele personale, brelocuri cumpărate) nu se scriu în sketch: se pun în `fans_local.h`, lângă `FanWave_UNO_Poarta.ino`, ignorat de git (model: `fans_local.example.h`), un rând pe card, de ex. `{"0A1B2C3D", "Andrei"},`. Sketch-ul îl include singur dacă există.
- RC522 citește doar taguri pe **13,56 MHz** (MIFARE Classic, NTAG). Brelocurile de interfon pe 125 kHz (EM4100) nu apar deloc în Serial Monitor. Dacă la pornire apare `Firmware Version: 0x0` sau `0xFF`, cipul nu primește comenzile: verifică firele SCK, MOSI și RST (`0x92` = bun).
- Un card scanat și fără laser (în `IDLE`) este acceptat la fel.

**ATmega – `FanWave_ATmega_Semnale.ino`**
- Doar reacționează la mesaje. La pornire face un test: verde, roșu, bip.
- Buzzer-ul din montaj e **pasiv** (sună doar cu ton), deci `BUZZER_PASSIVE = true` și sketch-ul folosește `tone(D8, 2000 Hz)`. Pentru un buzzer activ: `BUZZER_PASSIVE = false` (și, dacă sună continuu, `BUZZER_ACTIVE_HIGH = false`).

**ESP32 – `FanWave_ESP32_Manager.ino`**
- Se conectează la un hotspot de 2.4 GHz și sincronizează ora prin NTP, pe fusul orar al României.
- Lista `FANS[] = { {nume, ble_id}, ... }`. **Numele trebuie să fie identice cu cele din UNO.**
- BLE: scanează reclamele cu Manufacturer Data. Primii 2 bytes reprezintă Company ID-ul `0xFFFF` (little-endian: `FF FF`), iar byte-ul 3 este `ble_id`.
- Ieșirea e confirmată când fanul e marcat ÎNĂUNTRU de cel puțin `MIN_INSIDE_MS = 10000`, iar telefonul lui e văzut cu RSSI netezit peste `EXIT_RSSI = -65` dBm timp de `EXIT_CONFIRM_MS = 1500`.
- Starea (înăuntru/afară) se ține **doar în RAM**, deci la restart se pierde. Aplicația trebuie să-și calculeze starea din istoricul `gate_events`, nu să se bazeze pe placă.

**Telefonul „fanului” (simulează brățara BLE)**
- În aplicația nRF Connect (Android): Advertiser → + → Add record → Manufacturer Data → Company ID `0xFFFF`, Data = `ble_id` în hexa (ex. `01`).

---

## 7. Ce trimite ESP32 în cloud

### 7.1 Supabase (sursa de date pentru aplicație)

```
POST {SUPABASE_URL}/rest/v1/gate_events
Headers:
  apikey: {SUPABASE_KEY}                     (cheia publică anon/publishable)
  Authorization: Bearer {SUPABASE_KEY}       (doar dacă cheia e JWT, adică începe cu "eyJ")
  Content-Type: application/json
  Prefer: return=minimal
Body:
  {"fan_name": "Andrei", "event": "intrat", "gate": "Poarta 1"}
```

| Câmp | Valori posibile |
|---|---|
| `event` | `intrat`, `iesit`, `trecere_fara_scanare` |
| `gate` | `Poarta 1` (intrare), `Iesirea principala` (ieșire) |
| `fan_name` | numele din firmware; `necunoscut` pentru `trecere_fara_scanare` |

`created_at` este pus de baza de date. Coloanele `fan_id` și `zone` există în tabel, dar ESP32 nu le completează.

### 7.1b Punct de zonă (WAVEZ 2)
Un ESP32 pus într-o zonă a festivalului (nu la ieșire) anunță că a văzut brățara cuiva acolo, ca prietenii și familia care îi pot vedea locul să afle unde e.
- **Cum se pornește:** în `FanWave_ESP32_Manager.ino`, `ZONA` = id-ul zonei din `backend/app/data/zones.json` (de exemplu `"scena-plajei"`). Cu `ZONA` gol, placa rămâne ieșirea, ca până acum.
- **Ce trimite**, când brățara e aproape (același prag `EXIT_RSSI` și aceeași confirmare de 1,5 s), cel mult o dată pe minut pentru același fan (`ZONE_REPEAT_MS`; dacă serverul nu răspunde cu 201, reîncearcă după 10 s, `ZONE_RETRY_MS`):
```
POST {SUPABASE_URL}/rest/v1/zone_sightings
apikey: {SUPABASE_KEY}                     (aceeași cheie ca la poartă)
Content-Type: application/json

{"fan_name": "Andrei", "zone": "scena-plajei"}
```
- **Răspunsul:** 201 fără corp.
- În modul zonă placa nu mai trimite `iesit`. Poarta existentă marchează deja singură locul omului la `intrat` și `iesit`.
- **Fără placă:** simulatorul `/poarta` are „Punct de zonă”, care trimite aceeași cerere din browser.

### 7.1c Cititorul de la stand: plata cu brățara
O placă separată, la un stand de mâncare sau băuturi: fanul plătește din portofelul WAVEZ apropiind brățara. Sketch: `hardware/firmware/WAVEZ_ESP32_Stand/WAVEZ_ESP32_Stand.ino`. Nu atinge poarta: pinii și protocolul UNO → ATmega + ESP32 rămân la fel.
- **Piese:** ESP32 DevKit și RC522 (la **3,3 V**). LCD 1602 cu modul I2C (`USE_LCD = 1`), LED verde, LED roșu și buzzer sunt opționale; fără ele, rezultatul apare în Serial Monitor.

| Piesa | ESP32 |
|---|---|
| RC522 SDA (SS) | GPIO5 |
| RC522 SCK / MOSI / MISO | GPIO18 / GPIO23 / GPIO19 |
| RC522 RST | GPIO4 |
| RC522 3.3V / GND | 3V3 / GND |
| LCD I2C SDA / SCL (opțional) | GPIO21 / GPIO22 (VCC la 5 V) |
| LED verde / LED roșu (opțional, prin 220 Ω) | GPIO25 / GPIO26 |
| Buzzer (opțional; pasiv: `BUZZER_PASSIVE = true`) | GPIO27 |
| Butonul BOOT (pe placă) | GPIO0: următorul produs |

- **De completat local** (nu în repo): `WIFI_SSID`, `WIFI_PASS`, `SERVER_URL` (adresa aplicației), `GATE_KEY` (aceeași cheie ca la poartă) și `STAND`. Produsele standului sunt în `PRODUCTS`, cu `sku` din `backend/app/data/wallet_menu.json`.
- **Ce trimite** când citește un card (același card e ignorat 4 s, ca să nu plătească de două ori):
```
POST {SERVER_URL}/api/wallet/band-pay
apikey: {GATE_KEY}
Content-Type: application/json

{"rfid_uid": "A1B2C3D4", "sku": "limonada", "qty": 1, "stand": "Barul Dunelor"}
```
- **Răspunsul** vine cu 200 și la refuz: `{"ok": true, "name": "Andrei", "balance": 32.0, ...}` dă verde, bip scurt și „Plătit! Andrei / Rămas 32 lei”; `{"ok": false, "reason": "Doar 18+"}` dă roșu, bip lung și motivul. 401 = cheie greșită. Serverul decide tot (sold, 18+, al cui e cipul); placa nu reîncearcă o plată, ca să nu încaseze de două ori.
- **Cipul trebuie legat de un cont** (`rfid_uid` al brățării), altfel răspunsul e „Brățară necunoscută”. Brățările demo au deja cipurile din `FANS`: Andrei `A1B2C3D4`, Maria `11223344`, Ioana `55667788`. Un card real se leagă din aplicație, în `/poarta`, „Brățara mea” → „Cipul brățării”, cu UID-ul din Serial Monitor („Card scanat, UID = …”). Rezerva pentru demo: în Serial Monitor, `nume Andrei` plătește după numele de pe brățară, doar dacă serverul are `DEMO_SEED=1`.
- **Serial Monitor** (115200, Newline): `lista`, `p 2` (alege produsul), `uid A1B2C3D4` (simulează cardul), `nume Andrei`.
- **Fără placă:** ecranul standului din `/poarta` trimite aceeași cerere din browser.

### 7.2 ntfy.sh (rezervă pentru demo, rămâne activ)
- Topicul pentru părinți primește „Andrei a intrat în festival (Poarta 1) la ora 18:42.” și „… a ieșit …”.
- Topicul pentru organizatori primește „Atenție: cineva a trecut prin Poarta 1 fără să scaneze brățara”.

### 7.3 Schema existentă (`hardware/FanWave_Supabase.sql`)
- `gate_events(id, created_at, fan_id, fan_name, event, gate, zone)`
- `crowd_counts(id, created_at, zone, passes)`: **nu e folosit** în configurația actuală. A fost pentru un numărător laser separat, care nu mai e în montaj.
- RLS (după issue #59): `anon` poate **doar insera** în `gate_events`, și doar evenimentele și porțile din firmware (fără `fan_id` și `zone`); **nu poate citi** numele fanilor. Numele le citește doar personalul (JWT cu `role = 'staff'`), iar publicul vede doar agregatele din view-ul `gate_totals`. `crowd_counts` are doar cifre, deci citirea publică rămâne. Realtime e activat pe ambele tabele.

---

## 8. Ce trebuie construit în aplicație

1. **Legarea identităților:** tabelul `fan_devices(user_id, display_name UNIQUE, rfid_uid, ble_id UNIQUE 0–255)`. `display_name` trebuie să fie identic cu numele din firmware. Adaugă un ecran „Brățara mea”, unde utilizatorul își vede `ble_id`-ul și instrucțiunile pentru nRF Connect (pentru demo) și unde admin-ul poate introduce UID-ul cardului.
2. **Legătura părinte–copil:** tabelul `guardian_links(parent_id, child_id, created_at)` și fluxul prin care un părinte își leagă contul de contul copilului (cod de invitație sau email). Un minor are cel puțin un părinte legat.
3. **Rezolvarea evenimentelor:** la fiecare insert în `gate_events`, printr-un trigger în baza de date sau o Edge Function, alege ce se potrivește stack-ului:
   - găsești `user_id` după `fan_name` în `fan_devices` și completezi `fan_id`;
   - creezi notificări (de ex. un tabel `notifications`) pentru toți părinții din `guardian_links`;
   - `trecere_fara_scanare` produce o notificare pentru utilizatorii cu rolul de organizator.
4. **Notificări pentru părinte:** în timp real, prin Supabase Realtime, de forma „Andrei a intrat în festival – Poarta 1 – 18:42”. Dacă stack-ul are deja push (FCM, Expo, OneSignal), trimite și push. Dacă nu are, propune varianta cea mai simplă care poate fi gata pentru demo.
5. **Ecranul copilului, văzut de părinte:** starea curentă („În festival” sau „În afara festivalului”, calculată din ultimul eveniment) și istoricul cronologic al intrărilor și ieșirilor.
6. **Dashboard pentru organizatori:** feed live cu alertele `trecere_fara_scanare`, numărul de persoane înăuntru (intrări minus ieșiri, pe fani unici) și ultimele evenimente de la porți.

---

## 9. Reguli obligatorii

- **Niciodată cheia `service_role`** în firmware sau în frontend. ESP32 folosește doar cheia publică, cu o policy de **insert**.
- **GDPR și minori:**
  - un părinte vede **doar** evenimentele copiilor legați de el;
  - un organizator vede **date agregate și alerte**, nu istoricul individual al minorilor;
  - un fan își vede propriul istoric.
- Scrie RLS pentru toate tabelele noi și păstrează `gate_events` fără citire pentru `anon` (policy-ul de read „demo” a fost scos în issue #59). Insert-ul pentru anon rămâne, ca ESP32 să poată scrie.
- **Nu schimba formatul trimis de ESP32.** Orice câmp în plus se rezolvă în baza de date (trigger sau lookup).
- Numele din trei locuri trebuie să coincidă exact: `FANS` din UNO, `FANS` din ESP32 și `fan_devices.display_name`. Comparația să fie case-insensitive.
- Textele pentru utilizator sunt în română.

---

## 10. Plan de test (fără hardware, apoi cu hardware)

La final, dă-mi:
1. Valorile exacte pentru `SUPABASE_URL` și `SUPABASE_KEY` din ESP32.
2. Comenzi `curl` care simulează ESP32:
   - intrarea lui Andrei: `{"fan_name":"Andrei","event":"intrat","gate":"Poarta 1"}`
   - ieșirea lui: `{"fan_name":"Andrei","event":"iesit","gate":"Iesirea principala"}`
   - o alertă: `{"fan_name":"necunoscut","event":"trecere_fara_scanare","gate":"Poarta 1"}`
3. Datele de seed: un părinte, un copil „Andrei” cu `ble_id` 1, legătura dintre ei și un organizator.
4. Pașii de verificare în aplicație pentru fiecare dintre cele 3 evenimente.

Testul cu hardware real:
1. Scanez cardul lui Andrei. Aplicația părintelui arată „a intrat”.
2. După cel puțin 10 secunde, apropii de ESP32 telefonul cu nRF Connect. Aplicația arată „a ieșit”.
3. Întrerup raza laser fără să scanez. Dashboard-ul organizatorului arată alerta.

---

## 11. Viziune de producție (context pentru pitch – NU implementa fără să cer)

- **Brățări:** brățări BLE cu baterie proprie pentru minori, independente de telefon, sau UHF RFID cu citire de la 1–2 m și cititoare față în față pe ambele părți ale culoarului. RC522 (câțiva cm) e doar pentru prototip.
- **Geofencing:** aplicația detectează intrarea în perimetrul festivalului prin GPS, iar porțile BLE confirmă.
- **Telefon descărcat:**
  - alertă către părinte când bateria copilului scade sub 15%;
  - „ultima dată văzut: Poarta 2, 22:15” când semnalul dispare;
  - QR pe brățară ca rezervă la poartă.
- **Harta aglomerației:** numărători laser sau BLE pe zone, pentru tabloul live al organizatorilor.
- **Plăți cashless:** al doilea RC522 la bar (cu atingerea brățării), cu soldul în aplicație.

### Serverul gratuit și poarta

Pe Render (plan gratuit) serverul adoarme după 15 minute fără cereri, iar trezirea durează zeci de secunde. ESP32 face `GET /api/health` la pornire și la fiecare 10 minute (`KEEPALIVE_MS`), iar cererile au timeout de 12 s (`HTTP_TIMEOUT_MS`) și încă o încercare dacă nu vine niciun răspuns. Înainte de demo: deschide o dată https://valuri.onrender.com/api/health.

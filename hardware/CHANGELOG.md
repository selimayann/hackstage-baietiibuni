# Changelog: hardware WAVEZ (poarta de festival)

Orice schimbare de pini, de protocol (mesajele UNO → ATmega + ESP32) sau de format trimis de ESP32 (`gate_events`) se notează aici și în tabelele din `hardware/README.md`.

## 2026-12-12 (noaptea): cititorul de la stand

- **Placă nouă, `WAVEZ_ESP32_Stand.ino`:** ESP32 + RC522 la un stand. La un card citit trimite `POST /api/wallet/band-pay` cu `{"rfid_uid", "sku", "qty", "stand"}` și antetul `apikey` (cheia porții), apoi arată rezultatul (LCD I2C, LED-uri și buzzer, toate opționale). Pinii sunt în `README.md`, 7.1c.
- Poarta nu se schimbă: pinii, protocolul UNO → ATmega + ESP32 și formatul `gate_events` rămân la fel.

## 2026-12-12 (noaptea): poarta mai sigură la demo

- **ESP32:** cererile către server au timeout de 12 s (`HTTP_TIMEOUT_MS`; implicit erau 5 s, prea puțin pentru Render trezit din somn), iar o intrare/ieșire fără niciun răspuns se mai încearcă o dată.
- **ESP32:** `keepAlive()` face `GET /api/health` la pornire și la fiecare 10 minute (`KEEPALIVE_MS`), ca serverul gratuit să nu adoarmă.
- **ESP32, punct de zonă:** „văzut aici” contează ca trimis doar la 201; altfel se reîncearcă după 10 s (`ZONE_RETRY_MS`), nu după un minut.
- **UNO:** după un „Acces permis” scanat înainte de laser, omul are 10 s (`PASS_GRACE_MS`) să treacă prin rază fără `WAIT` și fără `ALERT`. Înainte, cine scana și trecea după mai mult de 3 s declanșa o alarmă falsă.
- Protocolul serial și cel HTTP nu se schimbă.

## 2026-12-12 (seara): WAVEZ 2

- ESP32: modul **punct de zonă**. Cu `ZONA` = id-ul unei zone (`backend/app/data/zones.json`), placa trimite `POST /rest/v1/zone_sightings` cu `{"fan_name", "zone"}` (aceeași cheie `apikey`), cel mult o dată pe minut pentru același fan, în loc de `iesit`. Cu `ZONA` gol, comportamentul nu se schimbă. Pinii și protocolul UNO → ATmega + ESP32 nu se schimbă; formatul `gate_events` nu se schimbă. Detalii în `README.md`, 7.1b.

## 2026-12-12 (după-amiază)

- ATmega: buzzer-ul din montaj e pasiv (sună doar cu ton, testat pe placă), deci `FanWave_ATmega_Semnale.ino` are `BUZZER_PASSIVE = true` și folosește `tone(D8, 2000 Hz)`. Pinii și protocolul nu se schimbă.

- `FanWave_Supabase.sql` (issue #59): `anon` nu mai poate citi `gate_events`; insert-ul acceptă doar evenimentele și porțile din firmware; numele le citește doar personalul; publicul vede doar agregate (`gate_totals`). Formatul trimis de ESP32 nu se schimbă (folosește deja `Prefer: return=minimal`, deci nu are nevoie de citire).

- Numele aplicației devine **WAVEZ** în documente și în textele afișate de plăci (LCD-ul UNO, mesajele de pornire, titlul notificărilor ntfy). Pinii, protocolul și formatul `gate_events` nu se schimbă; numele fișierelor `.ino` rămân.
- Backend-ul e al nostru (FastAPI), pe aceeași rută `POST /rest/v1/gate_events`; Supabase rămâne doar ca variantă veche. În ESP32: `SUPABASE_URL` = adresa site-ului, `SUPABASE_KEY` = `GATE_API_KEY`.
- Scos numele unui festival real din `README.md` (Art. 9.1).

## 2026-12-12

- Versiunea inițială: poartă cu RFID + laser (UNO + ATmega), ieșire BLE + notificări (ESP32), tabel gate_events.

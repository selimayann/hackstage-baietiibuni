# Changelog: hardware WAVEZ (poarta de festival)

Orice schimbare de pini, de protocol (mesajele UNO → ATmega + ESP32) sau de format trimis de ESP32 (`gate_events`) se notează aici și în tabelele din `hardware/README.md`.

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

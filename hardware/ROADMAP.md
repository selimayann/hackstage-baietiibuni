# Roadmap: FanWave în producție

Task-uri viitoare, din secțiunea 11 a `hardware/README.md` („Viziune de producție”). **Niciunul nu se implementează fără o cerere explicită.**

Prioritate: **P1** = cel mai important pentru siguranța minorilor; **P3** = util, dar poate aștepta. Efortul e o estimare brută, pentru o echipă mică.

| # | Task | Prioritate | Efort estimat | De ce |
|---|---|---|---|---|
| 1 | **Brățări BLE cu baterie proprie pentru minori**, independente de telefon. Firmware de beacon cu `ble_id` fix și tabel de asociere brățară–cont. | P1 | 2–3 săptămâni (hardware + firmware + asociere în aplicație) | Ieșirea nu mai depinde de telefonul copilului, care se poate descărca sau poate rămâne la altcineva. |
| 2 | **Alertă de baterie scăzută** către părinte, când telefonul sau brățara copilului scade sub 15%. | P1 | 3–5 zile (raportarea bateriei + notificare) | Părintele află înainte să piardă legătura cu copilul. |
| 3 | **„Ultima dată văzut”**, de exemplu „Poarta 2, 22:15”, când semnalul dispare. Se calculează din ultimul eveniment `gate_events` și din ultimul beacon văzut. | P1 | 3–5 zile (evenimente de semnal pierdut/revenit + ecran) | Când nu mai e semnal, părintele are măcar ultimul punct cunoscut. |
| 4 | **Cititoare UHF RFID** cu citire de la 1–2 m, montate față în față pe ambele părți ale culoarului, în locul RC522 (câțiva cm). | P2 | 2–4 săptămâni (hardware, montaj, calibrare) | Fluxul la poartă devine rapid, fără ca fiecare să-și apropie brățara de cititor. |
| 5 | **QR pe brățară, ca rezervă la poartă** când brățara sau telefonul nu răspund. | P2 | 2–3 zile (generare QR + scanare la poartă) | Nimeni nu rămâne blocat la intrare din cauza unei baterii. |
| 6 | **Geofencing din aplicație**: GPS detectează intrarea în perimetrul festivalului, iar porțile BLE confirmă. | P2 | 1–2 săptămâni (permisiuni de localizare, perimetru, reconciliere cu porțile) | Al doilea semnal independent pentru intrare și ieșire. |
| 7 | **Harta aglomerației**: numărători laser sau BLE pe zone, pentru tabloul live al organizatorilor (tabelul `crowd_counts` există deja). | P2 | 1–2 săptămâni (senzori pe zone + agregare + hartă) | Organizatorii văd din timp zonele periculoase. |
| 8 | **Plăți cashless**: al doilea RC522 la bar, cu atingerea brățării și soldul în aplicație. | P3 | 2–3 săptămâni (cititor la bar, portofel, reconciliere, sold returnat) | Biletul și banii în același loc. Cere atenție la reglementările pentru plăți. |

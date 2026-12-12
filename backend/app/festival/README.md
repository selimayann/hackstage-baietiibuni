# festival (Onete)

Ziua festivalului: aglomerația simulată, estimarea pe 30 de minute și avertizările. Contract: `docs/API_CONTRACT.md`, „Ziua festivalului”.

- **Zonele:** `data/zones.json`. `capacity` e limita de siguranță, `usual` cât de plină e zona într-o zi normală.
- **Simulatorul** (`store.py`) înlocuiește senzorii. Timpul merge de 15 ori mai repede (`SPEED`), deci 30 de minute trec în 2.
- **Estimarea** prelungește tendința ultimelor 5 minute. Nu știe ce scenariu rulează, deci ar merge la fel cu senzori reali.
- **Pentru asistent:** `live_status()` (ce vede un vizitator).

**În demo:** la `/organizator`, apasă „Se umple fața scenei”. Avertizarea apare după 40–55 de secunde, iar zona devine periculoasă după vreo 2 minute și jumătate. „Înapoi la normal” șterge tot.

Rutele `/organizer/*` cer rolul `organizer`. Avertizările critice ajung și ca notificare la toți organizatorii, o dată pe scenariu.

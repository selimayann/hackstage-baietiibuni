# studio (Petru)

Studioul artistului: cifrele, recomandările AI și mesajele traduse. Contract: `docs/API_CONTRACT.md`, „AI și studioul artistului”.

| Fișier | Ce conține |
|---|---|
| `store.py` | `overview`, `insights` (AI cu cache 10 min, fără cheie: reguli peste aceleași cifre), `broadcast` și `broadcasts` |
| `../data/studio_seed.json` | date de pornire FICTIVE, ca pagina să nu fie goală în demo |
| `../routers/studio.py` | rutele `/studio/*`, doar pentru rolul `artist` |

**Până livrează Ayan** (`role`, `require_role`, `subscriptions`, `notifications`, `docstore`):
- studioul e doar pentru conturile cu `role = artist` și `artist_slug` (#67);
- pentru prezentare, `STUDIO_DEMO=1` în `backend/.env` lasă orice cont logat să **citească** studioul artistului demo (`luna-valcu`); trimiterea mesajelor cere mereu rolul de artist;
- mesajul ajunge la fanii fictivi din seed (traducerile se văd în pagină), iar mesajele stau în memorie.

Codul folosește automat funcțiile lui Ayan când apar, fără alte schimbări.

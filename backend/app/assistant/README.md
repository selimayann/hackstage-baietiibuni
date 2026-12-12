Codul asistentului AI (Petru): prompt-ul de sistem, tool-urile și bucla Messages API. Task: docs/team/petru.md.

| Fișier | Ce conține |
|---|---|
| `agent.py` | `run_chat(messages, cart_id)`: bucla de tool-uri pe `claude-opus-5-5`, prompt-ul de sistem |
| `tools.py` | definițiile tool-urilor și execuția lor (apelează `app/core/services.py` și `app/content/store.py`) |

Cheia: `ANTHROPIC_API_KEY` în `backend/.env`. Fără ea, `POST /api/assistant/chat` întoarce 503 și widget-ul se dezactivează cu explicație.

## Cereri către alți membri

| Către | Ce | Stare |
|---|---|---|
| Onete | `content/store.py`: `list_places`, `list_faq`, `get_regulament`, `camping_availability` | rezolvat |
| Onete | `data/bookables.json` cu sku-urile de camping, mese, padel | rezolvat |
| Onete | `MapPage` citește `?loc=<slug>` și selectează pinul | rezolvat |
| Onete | punctele medicale cu `category: "medical"` | rezolvat |
| Ayan | camping: `add_item` cu `selection` `from/to` înmulțește prețul cu nopțile | rezolvat (`pricing.unit_price`) |

## Scenarii de demo (verificate cu Claude real, 2026-12-12)

| Mesaj | Ce trebuie să facă |
|---|---|
| PITCH pas 7: „Suntem 4 prieteni, 3 zile, buget 1500 lei de persoană, vrem rock și camping” | plan pe zile cu concertul rock real, camping, buget cu comisioane și rest; butoane „Adaugă în coș” (~25s) |
| apoi „Pune în coș” | adaugă direct în coș (are `cart_id`), coșul se actualizează (~12s) |
| PITCH pas 8: „Pot intra cu cort propriu?” | da, parcelă în Camping Pescărușul, preț cu comisioane, reguli de camping, cu surse (~10s) |
| „Suntem 3 prieteni, 14–17 iulie, buget 1500 RON, ne place techno. Fă-ne un plan.” | plan pe zile, bilete și camping, buget cu comisioane și rest |
| „Am 16 ani, pot intra singur?” | da, cu acord scris; citează regulamentul; buton spre Punctul de informare |
| „Ce am voie să aduc?” | permise și interzise, cu sursa |
| „Unde e cel mai apropiat punct medical?” | 112 pentru urgențe, punctele medicale cu program, butoane „Arată pe hartă” |
| „Scrie-mi o compunere despre toamnă.” | refuză politicos și spune cu ce poate ajuta |

Transcrierea reală a pașilor 7–8, pentru planul B din pitch: `docs/demo/asistent-pasii-7-8.md`.

Același mesaj poate da planuri puțin diferite (de exemplu bilete de o zi sau abonament): nu vă bazați pe un text identic la demo.

Codul asistentului AI (Petru): prompt-ul de sistem, tool-urile și bucla Messages API. Task: docs/team/petru.md.

| Fișier | Ce conține |
|---|---|
| `agent.py` | `run_chat(messages, cart_id)`: bucla de tool-uri pe `claude-opus-5-5`, prompt-ul de sistem |
| `tools.py` | definițiile tool-urilor și execuția lor (apelează `app/core/services.py` și `app/content/store.py`) |
| `stubs.py` | date fictive folosite doar cât timp funcțiile reale ridică `NotImplementedError` |

Cheia: `ANTHROPIC_API_KEY` în `backend/.env`. Fără ea, `POST /api/assistant/chat` întoarce 503 și widget-ul se dezactivează cu explicație.

## Cereri către alți membri

| Către | Ce | De ce | Stare |
|---|---|---|---|
| Onete | `content/store.py`: `list_places`, `list_faq`, `get_regulament`, `camping_availability` | asistentul răspunde din FAQ/regulament și arată locuri reale; acum folosește stub-uri | deschis |
| Onete | `data/bookables.json` cu sku-urile de camping (și mese, padel) | butonul „Adaugă în coș” pentru camping dă „Produsul nu există” până atunci | deschis |
| Onete | `MapPage` citește `?loc=<slug>` și selectează pinul | butonul „Arată pe hartă” al asistentului duce la `/harta?loc=<slug>` | deschis |
| Onete | punctele medicale cu `category: "medical"` în `places.json` | demo: „unde e cel mai apropiat punct medical?” | deschis |
| Ayan | camping: `add_item` cu `selection` `from/to` înmulțește prețul cu nopțile | să se potrivească bugetul din plan cu coșul | rezolvat (`pricing.unit_price`) |

# Petru: asistentul AI (Claude)

**Partea ta e diferențiatorul principal** pentru originalitate și impact. Originalul nu are asistent.

**Citește întâi:**
- `docs/RECON.md`, secțiunile 4, 5, 6 și 9 (rândul „Asistent AI”);
- `docs/API_CONTRACT.md`, secțiunile Asistent AI și „Interfața Python internă”;
- skill-ul `claude-api`, înainte să scrii cod cu SDK-ul `anthropic`.

**Fișierele tale:** `backend/app/assistant/**`, `backend/app/routers/assistant.py`, `frontend/src/components/assistant/**`.

## Ce face originalul (din RECON)

**Informațiile sunt împrăștiate** [S] [P]: FAQ separat, regulament, transport pe orașe, pachete, calendar, hartă cu 182 de standuri. Omul trebuie să le adune singur.

**Nu există asistent.** Ca să planifici câteva zile cu bilet, camping, o masă și transport, treci prin multe pagini și ajungi la un coș cu comisioane apărute la final.

## Ce facem noi

**Un asistent de vacanță**, care:
- **răspunde la întrebări** din regulament și FAQ, de exemplu „am 16 ani, pot intra singur?” sau „ce am voie să aduc?”, cu sursa citată;
- **face un plan de vacanță** din „suntem 3 prieteni, 14–17 iulie, buget 1500 RON, ne place techno”, cu zile, evenimente, camping și buget total cu comisioane;
- **pune planul în coș** după confirmarea omului (acțiuni `add_to_cart`);
- **arată pe hartă** („unde e cel mai apropiat punct medical?”, cu `show_place`).

## Schimbări din core care te privesc (de la Ayan, 12 dec)

Citește-le înainte de task-uri. Nu ai niciun issue deschis de la Ayan.

**De verificat la tine**
- **Limita de request-uri:** `POST /api/assistant/*` acceptă 15 mesaje pe minut de pe același IP. Peste limită vine 429, cu mesajul în `detail` și antetul `Retry-After`. Verifică dacă widgetul arată mesajul în loc de o eroare generică.
- **Numele locațiilor** s-au schimbat. Dacă ai nume vechi (Arena VALURI, Promenada, Grădina de Bere) în prompt, în exemple sau în teste, înlocuiește-le.

**De știut, fără nimic de schimbat**
- **Funcțiile din `app/core/services.py`** pe care le folosești (`list_events`, `get_event`, `get_product`, `add_item`, `get_cart`) au aceleași semnături.
- **Camping, mese și padel:** `add_item` verifică acum locurile pe fiecare noapte și pe fiecare oră. Când nu mai e loc, ridică o eroare cu mesaj în română, pe care o prinzi deja.
- **Comenzile și biletele** se deschid doar cu tokenul comenzii sau din contul cumpărătorului. Asistentul nu le citește; dacă va avea nevoie, deschide un issue pentru Ayan.
- **Cheia Anthropic** e pusă pe Render, deci asistentul merge și pe site-ul public.
- **Site-ul public:** https://valuri.onrender.com. Fiecare merge pe `main` se publică singur în câteva minute, deci `main` trebuie să meargă mereu.
- **Baza de date:** conturile, coșurile, comenzile, biletele și stocul stau în PostgreSQL (în Docker) sau SQLite (local, fără configurare). După pull: `pip install -r requirements.txt` în `backend/`, sau `docker compose up --build`.
- **Locațiile au nume noi** (Art. 9.1): Scena Dunelor (`scena-dunelor`), Faleza Valurilor (`faleza-valurilor`), Curtea cu Nuci (`curtea-cu-nuci`). Scena Plajei rămâne. Trei evenimente au slug nou: `luna-valcu-faleza-10-iul`, `seara-de-jazz-curte-12-iul`, `balkan-night-curte-19-iul`.

## Task-uri, în ordine

1. **Bucla de tool-uri** (`assistant/agent.py`): Messages API cu `claude-opus-5-5`. Cheia vine din `ANTHROPIC_API_KEY`, din `backend/.env`.
   - Prompt-ul de sistem e în română.
   - Brandul e fictiv: „VALURI”. Asistentul nu inventează prețuri, le ia doar din tool-uri.
2. **Tool-urile** (`assistant/tools.py`) apelează funcțiile interne din contract:
   - `search_events` și `get_event`, din `app/core/services.py` (Ayan);
   - `get_faq`, `get_regulament`, `find_places` și `camping_availability`, din `app/content/store.py` (Onete);
   - `add_to_cart`, care doar **propune** acțiunea; frontend-ul o execută după confirmare, sau direct dacă există `cart_id`.
   - Până când ceilalți livrează, folosește stub-uri cu date de test în fișierele tale.
3. **Ruta** `POST /api/assistant/chat` (`routers/assistant.py`), după contract: `{messages, cart_id?}` întoarce `{reply, actions, cart?}`. Tratează erorile API (fără cheie sau rate limit) cu un mesaj prietenos.
4. **Widget-ul de chat** (`components/assistant/AssistantWidget.tsx`):
   - bula din colț se deschide într-un panou, cu istoric și sugestii de start („Planifică-mi un weekend”, „Ce am voie să aduc?”);
   - acțiunile apar ca butoane: „Adaugă în coș” (`useCart().addItem` sau `replaceCart`), „Vezi evenimentul”, „Arată pe hartă”;
   - Denis îl montează deja în Layout.
5. **Calitatea răspunsurilor:** 5–6 scenarii de demo, cu răspunsuri verificate. Asistentul refuză politicos subiectele din afara aplicației și nu dă sfaturi medicale sau legale peste regulament.
6. **Polish:** stare de încărcare, „Asistentul scrie…”, accesibilitate (focus și `aria-live`) și ce se întâmplă când lipsește cheia (asistentul e dezactivat, cu explicație).

## Dependențe

- **Ayan:** `services.py`, adică evenimentele și coșul.
- **Onete:** `content/store.py`, adică FAQ, regulamentul, locurile și camping-ul.
- **Ambii** au semnăturile fixate în contract. Lucrezi pe stub-uri până le livrează.

## Pentru demo

Arată un plan de 3 zile pentru un grup, cu buget, pus în coș cu un click. Apoi o întrebare din regulament, cu răspuns citat.

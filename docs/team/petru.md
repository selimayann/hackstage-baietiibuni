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

## WAVEZ 2: task-ul tău nou (12 dec, seara)

**Are prioritate față de tot ce e mai jos, în afară de issue-urile deschise pe numele tău.** Citește întâi `docs/WAVEZ2.md` (ce construim, ordinea, regulile), apoi partea „WAVEZ 2” din `docs/API_CONTRACT.md`. Tipurile și funcțiile din `types.ts` și `client.ts` sunt deja scrise, iar rutele din `App.tsx` sunt înregistrate.

**Tu îi dai lui Zirka voce și unelte noi, și faci din placă un punct de zonă.**

**Fișierele tale:** `backend/app/assistant/**`, `frontend/src/components/assistant/**`, `hardware/**`, `frontend/src/pages/gate/**`.

1. **Numele:** asistentul se numește **Zirka**, peste tot.
   - **Modelul:** Zirka merge pe Sonnet (`MODEL = "claude-sonnet-5-5"` în `assistant/agent.py`). Răspunde mai repede, iar la voce asta se simte.
2. **Unelte noi** (toate primesc contul din `ToolContext.user_id`):
   - `find_friend(name)`: din `location.people_for(user)`. Răspunde cu zona și de când („Andrei e lângă Scena Plajei, văzut acum 2 minute”). Dacă omul nu își împarte locația, spune asta, fără să ghicească. Adaugă acțiunea `locate`.
   - `navigate(page)`: acțiunea `navigate` cu ruta (`/portofel`, `/revanzare`, `/prieteni`…). Ține lista de rute într-un singur loc.
   - `ask_discount(reason)`: cheamă `discounts.grant(user, reason)`. Serverul hotărăște procentul și dacă se dă. Zirka transmite doar rezultatul; un refuz e un răspuns normal, nu o eroare. Adaugă acțiunea `discount`.
3. **Personalitatea:** prietenos, scurt, cu puțin umor. La reduceri se lasă rugat, dar nu promite ce n-a primit de la server și nu spune limitele organizatorului.
4. **Vocea** (în browser, fără servicii plătite): recunoaștere cu `SpeechRecognition`, rostire cu `speechSynthesis`, în limba omului. Scoate-le într-un hook, de exemplu `useZirkaVoice()`, cu stările `idle`, `listening`, `thinking`, `speaking` și textul curent: Robert îl folosește în ecranul `/zirka`.
   - Buton de microfon ca variantă sigură. Unde browserul nu are recunoaștere vocală, rămâne scrisul, cu un mesaj clar.
   - „Hei, Zirka” ca ascultare continuă e ultimul pas, doar cu ecranul deschis.
5. **Placa, punct de zonă:** un ESP32 pus într-o zonă trimite `POST /rest/v1/zone_sightings` cu antetul `apikey` (aceeași cheie ca la poartă) și corpul `{"fan_name": "Andrei", "zone": "scena-plajei"}` când vede brățara. Serverul răspunde 201 fără corp. Poarta existentă marchează deja singură locul la `intrat` și `iesit`, fără schimbări pe placă.
6. **Simulatorul `/poarta`:** adaugă „Punct de zonă”, care trimite aceeași cerere din browser. E plasa de siguranță pentru demo.

**Ordinea:** 2 (în scris), 5 și 6, apoi 4, apoi „Hei, Zirka”.

**Cum verifici:** ca `mama`, scrii „unde e Andrei?” după ce simulatorul l-a văzut la Scena Plajei. Ceri o reducere de două ori: a doua oară Zirka spune că ai deja una.

## WAVEZ: task-urile tale noi (12 dec)

**Astea au prioritate față de tot ce e mai jos în fișier.** Aplicația devine WAVEZ, locul în care artiștii se întâlnesc cu fanii lor.

**Citește întâi:**
- `docs/WAVEZ.md`: povestea, rolurile, cine ce face și drumul de demo;
- `docs/API_CONTRACT.md`, partea „WAVEZ”: „AI și studioul artistului”, plus „Familie, brățară, poartă și notificări”;
- `frontend/src/api/types.ts` și `client.ts`, partea „WAVEZ”: tipurile și funcțiile sunt deja scrise.

**Reguli:** fă P1 cap-coadă înainte de P2. Banii sunt simulați, numele sunt fictive, iar paginile arată o stare goală cât timp un backend nu e gata (rutele răspund 404).

**Gata de la Ayan (12 dec):** tot nucleul P1 e pe `main`, deci poți renunța la datele de probă.
- **Ruta porții** merge: `POST /rest/v1/gate_events` cu antetul `apikey`. Local, cheia e `poarta-local` (din `docker-compose.yml`). Am verificat simulatorul tău și „Brățara mea” cu ea.
- **Pentru placă:** `SUPABASE_URL` devine `https://valuri.onrender.com`, iar `SUPABASE_KEY` cheia de pe Render (ți-o dă Ayan pe privat).
- **Brățările demo** sunt cele din `FANS`: Andrei (1), Maria (2), Ioana (3). Un cont nou primește numere de la 10 în sus.
- **Presale:** `services.add_item` primește acum și `user_id`. Fără el, biletele unui eveniment în presale sunt refuzate. Vezi issue-ul pentru asistent.
- **Rolul `artist`, `get_user`, `subscribers`, `notify` și `docstore`** există, deci studioul trimite mesajele abonaților reali. Contul `lena@wavez.demo` e abonat la `luna-valcu` și primește mesajul în germană.
- **Limitele de cereri** din issue-ul tău #62 sunt puse (broadcast 5, insights 10, moderare 30 pe minut).
- **Conturi demo pentru testat** (cu `docker compose up --build`, parola `demo12345`): `ioana@wavez.demo` (fan), `mama@wavez.demo` și `andrei@wavez.demo` (părinte și copil de 15 ani, deja legați), `lena@wavez.demo` (limba germană), `artist@wavez.demo` (artistul `luna-valcu`), `organizator@wavez.demo`. Pe site-ul public parola e alta: cere-o lui Ayan.

**Partea ta: AI-ul și hardware-ul.** Faci și backend-ul, și paginile.

**Fișierele tale noi:** `hardware/**`, `backend/app/ai/**`, `backend/app/studio/**`, `backend/app/routers/studio.py` (deja înregistrat), `frontend/src/pages/studio/**`, `frontend/src/pages/gate/**`, `frontend/src/components/studio/**`. Rămân ale tale și `assistant/**`.

**Despre montajul tău (răspunsul din issue #48)**
- **Ruta rămâne cea din firmware:** Ayan face `POST /rest/v1/gate_events` în backend-ul nostru, cu antetul `apikey` verificat față de `GATE_API_KEY`. Nu reflash-uiești formatul.
- **Aplicația nu folosește Supabase.** În `.ino` schimbi doar două valori, local, înainte de upload: `SUPABASE_URL` devine `https://valuri.onrender.com`, iar `SUPABASE_KEY` devine cheia porții (ți-o dă Ayan; nu începe cu `eyJ`, deci firmware-ul nu trimite `Authorization`).
- **Numele** din `FANS` trebuie să fie numele brățării din contul demo al copilului: `Andrei`.
- Legătura părinte–copil, brățările, notificările și istoricul sunt la Ayan, în baza noastră de date (fără RLS: accesul e verificat în backend).

**P1: intră în demo**
1. **Numele WAVEZ în `hardware/`:** înlocuiește „FanWave” în `README.md`, `ROADMAP.md`, `CHANGELOG.md` și în textele de pe LCD. Notează în README că backend-ul e al nostru și că Supabase a rămas doar ca variantă veche. Numele fișierelor `.ino` pot rămâne.
2. **Simulatorul de poartă** (`/poarta`, `Gate.tsx`): trei butoane mari, „A intrat”, „A ieșit” și „Trecere fără scanare”, cu numele fanului și poarta. Trimite exact cererea plăcii, prin `sendGateEvent(apiKey, ...)`. E plasa de siguranță dacă montajul sau WiFi-ul cedează în demo și felul în care testează ceilalți fără hardware. Cheia se scrie în pagină și rămâne doar în `sessionStorage`.
3. **„Brățara mea”,** în aceeași pagină, pentru omul logat: numele de pe brățară (`getWristband`, `setWristband`), `ble_id`-ul și pașii pentru nRF Connect, pe scurt.
4. **Asistentul în limba omului:** răspunde în limba în care i se scrie; pentru un om logat, pornește de la `User.language`. Adaugă tool-ul „cine cântă acum și ce urmează”, din programul evenimentelor (`services.get_event`).
5. **Studioul artistului** (`/studio`, `Studio.tsx`, doar rol `artist`) și `GET /studio/overview`: fani pe țări și pe limbi, cât revin, ce îi aduce înapoi, harta orașelor care îl cer. Cifrele vin din `community.store` (Robert), din abonamente (Ayan) și dintr-un fișier de pornire fictiv al tău, ca pagina să nu fie goală.
6. **Recomandările AI** (`GET /studio/insights`): trei carduri, „Fani care se îndepărtează”, „Unde ar merita un concert” și „Ce lansare a mers bine”. Fiecare arată cifrele pe care se bazează și un pas concret. Fără cheie API, cad pe reguli simple peste aceleași cifre.
7. **Mesajul tradus** (`POST /studio/broadcast`): artistul scrie o dată, iar fiecare urmăritor primește notificarea în limba lui (`ai.translate.translate`, apoi `notifications.notify`). În pagină, arată traducerile trimise.

**P2: întregește promisiunea**
8. **Moderarea** (`app/ai/moderation.py` și `POST /moderation/check`): oprește mesajele toxice, hărțuirea și spamul, cu o explicație scurtă pentru om. Fără cheie, cade pe o listă de cuvinte. Robert o cheamă la comentarii și la clipuri.
9. **Asistentul în ziua festivalului:** tool-uri peste `festival.store.live_status()` și `list_trips()` (Onete): „unde e aglomerat?”, „unde e apă?”, „când pleacă autobuzul?”.
10. **Asistentul și minorii:** pentru un cont cu `is_minor`, nu recomandă alcool și nu trimite spre produse `adults_only`.

**P3**
11. Sumarul zilnic pentru artist, generat de AI, ca notificare.

**Depinzi de:** Ayan (ruta porții, `require_role`, `notify`, `get_user`), Robert (`community.store`), Onete (`festival.store`, doar la P2).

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

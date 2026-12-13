Codul asistentului AI (Petru): prompt-ul de sistem, tool-urile și bucla Messages API. Task: docs/team/petru.md.

| Fișier | Ce conține |
|---|---|
| `agent.py` | `run_chat(messages, cart_id, user)`: bucla de tool-uri pe `claude-opus-5-5`, prompt-ul de sistem; pentru omul logat adaugă un bloc cu limba preferată (`User.language`) și, la minori, regulile de vârstă |
| `tools.py` | definițiile tool-urilor și execuția lor (apelează `app/core/services.py` și `app/content/store.py`); `whats_on` = cine cântă acum și ce urmează, din `happenings`; `crowd_status` = harta live (Onete, date simulate); `bus_trips` și `list_lodging` (Onete); `add_to_cart` trimite contul omului la `add_item` când nucleul îl acceptă (presale) |

Cheia: `ANTHROPIC_API_KEY` în `backend/.env`. Pentru demo (pasul 3 din PITCH, „Who's playing now?”), `ASSISTANT_DEMO_NOW=2027-07-17T22:30` fixează „acum” în sezon; gol = ora reală. Fără ea, `POST /api/assistant/chat` întoarce 503 și widget-ul se dezactivează cu explicație.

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
| „Who is playing on July 17 2027 at 10:30pm, and what's next?” | răspunde în engleză: Echo Delta pe Scena Principală, apoi următoarele momente, cu buton spre eveniment |
| „Was darf ich zum Festival mitbringen?” | răspunde în germană, cu permise și interzise și sursa din regulament |
| „Where is it crowded right now?” | în engleză, zonele cu nivelul lor, temperatura, spune că datele sunt simulate, buton spre apă |
| „Unde găsesc apă gratis lângă faleză?” | Apă Faleză (non-stop), buton „Arată pe hartă” |
| „Suntem 2, vrem să venim din Constanța pe 16 iulie și să ne întoarcem după concert. Pune în coș.” | dus 16 iulie, biletele de zi, întoarcere cu cursa de noapte din 17 iulie (00:30 sau 04:30), toate în coș |
| „Am acces la presale la concertul de lansare Luna Vâlcu?” | logat: da/nu, de ce și cum obține acces (abonare sau punctele care lipsesc); nelogat: îl roagă să intre în cont; vânzarea publică pe 20 decembrie |
| „Unde e cel mai apropiat punct medical?” | 112 pentru urgențe, punctele medicale cu program, butoane „Arată pe hartă” |
| „Scrie-mi o compunere despre toamnă.” | refuză politicos și spune cu ce poate ajuta |

Transcrierea reală a pașilor 7–8, pentru planul B din pitch: `docs/demo/asistent-pasii-7-8.md`.

Același mesaj poate da planuri puțin diferite (de exemplu bilete de o zi sau abonament): nu vă bazați pe un text identic la demo.

## Helios, fostul Helios (WAVEZ 2)

**Numele (#195):** asistentul se numește **Helios** (masculin) în tot ce vede sau aude omul: promptul, textele din widget (`ASSISTANT_NAME` în `zirka.ts`) și cuvântul de trezire „Hei, Helios”. Ruta `/zirka`, numele de fișiere, componentele (`ZirkaOrb`, `useZirkaVoice`) și tipurile rămân cu numele vechi.

- **Numele și modelul:** asistentul (acum Helios) merge pe `claude-sonnet-5-5` (mai rapid, contează la voce). Personalitate: asistent de bord în felul lui Jarvis (calm, politicos, precis, cu umor sec; vorbește cu „dumneavoastră” și, când știe prenumele, pe nume); la reduceri se lasă rugat, dar nu promite ce n-a primit de la server. O întrebare pusă cu vocea (`context.voice`) primește un răspuns de 1–3 propoziții, cum se vorbește, cu efort mic, ca să plece repede.
- **Unelte noi** (`tools.py`): `navigate(page)` (rutele în `ROUTES`, un singur loc; acțiunea `navigate`), `find_friend(name)` (peste `app.core.location.people_for`, acțiunea `locate`), `ask_discount(reason)` (peste `app.core.discounts.grant`, acțiunea `discount`). Cât timp modulele lui Ayan lipsesc, Helios spune că funcția nu e pornită încă.
- **Vocea** (`frontend/src/components/assistant/useZirkaVoice.ts`): `SpeechRecognition` + `speechSynthesis` din browser, fără servicii plătite. Stări `idle`, `listening`, `thinking`, `speaking`; `listen()`, `stop()`, `speak(text)`, `setThinking(on)`, `startWake()` pentru „Hei, Helios” (ascultare continuă cât timp ecranul e deschis). În widget: butonul de microfon; o întrebare spusă primește răspuns și cu vocea. Bula ținută apăsată ascultă de pe orice pagină fără să deschidă chatul (ce aude și ce răspunde apar lângă ea, iar conversația rămâne în chat); trasă, se mută pe ecran (`useDockPosition.ts`). Comenzile simple („du-mă la hartă”, „înapoi”, „taci”) se fac pe loc, în browser (`voiceCommands.ts`), fără server; omul îl poate întrerupe pe Helios vorbind peste el. Vocea care se aude vine de pe server (`app/assistant/voice.py`: două voci naturale și una clasică, alese din `VoicePicker`; cea bărbătească e coborâtă și încetinită puțin, ca un asistent de bord). În browser, vocea de pe server trece printr-un strat de sunet discret (`heliosFx.ts`: claritate, strălucire, o cameră foarte mică), doar dacă sunetul paginii e deja pornit. Unde browserul nu are recunoaștere (Firefox), butonul nu apare și rămâne scrisul.


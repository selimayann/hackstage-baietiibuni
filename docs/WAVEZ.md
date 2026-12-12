# WAVEZ: locul în care artiștii se întâlnesc cu fanii lor

Aplicația noastră nu mai e doar un site de bilete. Devine **WAVEZ**: o platformă pentru fani, artiști, părinți și organizatori. Tot ce am construit până acum (catalog, coș, checkout simulat, bilete, hartă, asistent) rămâne și devine partea de „bilete și ziua festivalului”.

Acest document e punctul de plecare pentru toți. Citește-l întreg, apoi secțiunea „WAVEZ” din `docs/team/<tu>.md`.

## De ce

Relația unui fan cu artistul se rezumă azi la un like și un bilet la concert. Fanul e un număr într-un raport, chiar dacă merge la fiecare concert. WAVEZ schimbă asta.

## Ce promitem, pe roluri

**Fanul**
- Află primul de o piesă nouă: sneak peek înainte de lansare și listening party online.
- Se poate abona la artist: conținut în premieră, merch în ediție limitată, șansa unui meet & greet sau a unei invitații la filmări.
- Strânge puncte care se transformă în ceva: merge la concerte, aduce prieteni, încarcă clipuri de la show-uri.
- Vede într-un singur calendar toate concertele artiștilor lui, nu doar pe cele de la noi.
- Prinde bilete la presale înaintea boților. Dacă nu mai poate ajunge, își revinde biletul în aplicație, la un preț corect.
- Apasă „Vreau concert aici” ca artistul să cânte în orașul lui.

**În ziua festivalului**
- Biletul și banii pentru băuturi sunt în același loc. Ce rămâne necheltuit se întoarce singur în cont.
- Își rezervă locul în autobuzul din Constanța sau Mangalia și găsește o cazare verificată.
- Pe hartă vede unde e aglomerat, unde e apă și unde e punctul de prim ajutor.
- Întreabă asistentul AI cine cântă acum sau pe unde s-o ia, iar asistentul răspunde în limba lui.

**Părintele**
- Contul copilului e legat de contul părintelui.
- Primește o notificare când copilul a intrat în festival și una când a ieșit.
- Poate rezerva pentru copil un loc în transportul organizat.
- Comunitatea e moderată de AI, care oprește mesajele toxice.
- Nicio reclamă la pariuri, alcool sau tutun nu ajunge la un cont de sub 18 ani. Un minor nu poate cumpăra alcool din portofel.

**Artistul**
- Își vede comunitatea: cine sunt fanii, din ce țări vin și ce îi aduce înapoi.
- Le scrie, iar mesajul ajunge tradus în limba fiecăruia.
- AI-ul îi arată din timp ce fani sunt pe cale să se îndepărteze, unde ar merita un concert și ce lansare a mers bine.
- Vede harta orașelor în care fanii îl așteaptă.

**Organizatorul**
- Are în timpul evenimentului un tablou live al mulțimii.
- E avertizat cu jumătate de oră înainte când o zonă devine periculoasă sau când căldura poate aduce un val de cazuri medicale.

## Cine ce face

| Cine | Zona | Ce construiește |
|---|---|---|
| **Ayan** | Nucleul | Roluri și vârstă, legătura părinte–copil, notificări, ruta porții și brățările, portofel, puncte, abonamente, presale, revânzare, conturi demo. Backend, plus contractul. |
| **Robert** | Fanul și artistul lui | Pagina artistului ca hub (urmărire, postări, sneak peek, listening party, abonare), feed-ul, calendarul unic, „Vreau concert aici”, comentarii, clipuri. Backend și pagini. |
| **Alex** | Banii și biletele fanului | Portofelul de festival, punctele și recompensele, presale-ul și revânzarea. Pagini, peste backend-ul lui Ayan. |
| **Onete** | Ziua festivalului | Autobuzul, cazarea verificată, harta live (aglomerație, apă, prim ajutor), tabloul organizatorului cu avertizări. Backend și pagini. |
| **Petru** | AI și hardware | Poarta cu Arduino (`hardware/`), simulatorul de poartă, asistentul în limba omului, moderarea, traducerile, studioul artistului cu recomandări AI. Backend și pagini. |
| **Denis** | Brand, roluri, părinți, pitch | Brandul WAVEZ, meniul pe roluri, notificările, zona părinților, reclamele filtrate pe vârstă, pitch-ul și demo-ul. |

Fișierele fiecăruia sunt în tabelul din `CLAUDE.md`. Contractul e în `docs/API_CONTRACT.md`, partea „WAVEZ”.

## Priorități

Timpul e scurt, deci fiecare are task-urile pe trei trepte. **Nu trece la P2 până nu merge P1 cap-coadă.**

- **P1: intră în demo.** Fără ele, povestea de mai jos se rupe.
- **P2: întregește promisiunea.** Le facem după ce P1 merge la toată lumea.
- **P3: dacă rămâne timp.**

## Povestea de demo (drumul pe care îl arătăm juriului)

Toate P1-urile servesc acest drum. Dacă un pas e al tău, el trebuie să meargă primul.

1. **Ioana, fan.** Deschide WAVEZ și urmărește un artist. Vede un sneak peek blocat, „în premieră pentru abonați”. Se abonează (plată simulată) și îl deschide. Primește puncte. *(Robert, Ayan)*
2. **Calendarul.** Vede toate concertele artistului, și cele din alte orașe. Apasă „Vreau concert aici” pentru Cluj. *(Robert)*
3. **Ziua festivalului.** Alimentează portofelul (simulat) și plătește o limonadă. Vede pe hartă unde e aglomerat și unde e apă. Întreabă asistentul în engleză cine cântă acum. *(Alex, Ayan, Onete, Petru)*
4. **Mama lui Andrei.** Contul lui Andrei, 15 ani, e legat de al ei. Andrei trece pe la poartă: taie raza laser și apropie brățara de cititorul din montajul lui Petru, iar pe telefonul mamei apare pe loc „Andrei a intrat în festival”. Dacă montajul nu merge, facem același pas din simulatorul `/poarta`. Andrei încearcă să cumpere o bere din portofel și e refuzat. *(Petru, Ayan, Denis, Alex)*
5. **Artistul.** Deschide studioul: fanii pe țări, harta cu orașele care îl cer (Cluj a urcat), recomandările AI. Scrie un mesaj, iar Ioana îl primește în română și un fan din Germania în germană. *(Petru, Robert)*
6. **Organizatorul.** Tabloul live arată o zonă care se umple. Apare avertizarea: „În 30 de minute, zona din fața scenei devine periculoasă”. *(Onete)*

Pașii 7 și mai departe (presale, revânzare, autobuz, recompense, clipuri) sunt P2.

## Reguli care rămân valabile

- **NIBIRU și artiștii reali (decizia echipei, #191, #197):** planeta principală se numește NIBIRU, iar pe ea sunt artiștii reali din line-up-ul NIBIRU 2027. Pe celelalte planete evenimentele sunt inventate, cu artiști reali, și scriu că sunt demo. Datele, scenele și prețurile din aplicație sunt pentru demo. Tot nu copiem poze, texte sau cod de pe nibiru.net, nu punem citate sau postări în gura artiștilor reali (postările din comunitate se văd ca exemplu), iar pozele artiștilor apar doar cu drepturi clare și sursa notată. Singurul logo din aplicație e cel al Beach, Please!, pe planeta lui. Slug-urile vechi (`valuri`, `luna-valcu` etc.) rămân identificatori interni.
- **Banii sunt simulați peste tot:** portofel, abonamente, revânzare. Fără procesatori reali și fără date de card.
- **Notificările sunt în aplicație.** Nu trimitem SMS-uri, emailuri sau push reale.
- **Datele live sunt simulate:** nu avem senzori de mulțime. Scriem asta clar în pagină („date simulate”).
- **Datele minorilor:** păstrăm doar ce e necesar. Părintele vede intrarea și ieșirea pe la poartă. Locul copilului îl vede doar dacă și copilul a pornit împărțirea locației (regula nouă din `docs/WAVEZ2.md`). Legătura se face cu acordul amândurora (codul părintelui, introdus de copil).
- **AI-ul are plasă de siguranță:** moderarea, traducerea și recomandările trebuie să meargă și fără cheie API (reguli simple sau text fix), ca demo-ul să nu depindă de rețea.
- **Cifrele din pitch au nevoie de sursă.** De exemplu „unul din cinci participanți e minor”: o spunem doar dacă avem de unde o cita.
- **Nu copiem cod** de pe nibiru.net și actualizăm `AI_USAGE.md` (Art. 5.2).

## Numele

- **Aplicația se numește WAVEZ.** Numele vine din `frontend/src/brand.ts` (Denis).
- **Festivalul fictiv rămâne „VALURI Festival 2027”:** e un eveniment găzduit pe WAVEZ. Numerele de comandă (`VAL-2027-…`) și codurile QR rămân cum sunt.
- **Site-ul public** rămâne la https://valuri.onrender.com.

## Lucruri puse la comun de Ayan, ca să nu le refacă nimeni

În backend, din `app/core/` (detalii în contract, „Interfața Python internă”):
- **Cine e omul:** `auth.optional_user`, `auth.require_user`, `auth.require_role("artist")`, `auth.get_user(id)`. Utilizatorul are `role`, `artist_slug`, `is_minor`, `language`, `country`.
- **Notificări:** `notifications.notify(user_id, kind, title, body, link=None)` și `notify_role(role, ...)`.
- **Puncte:** `points.award(user_id, reason, amount, description)`.
- **Abonamente:** `subscriptions.is_subscribed(user_id, artist_slug)`.
- **Date care trebuie păstrate:** `docstore.put / get / find / delete`, un loc generic în baza de date. Nu-ți face fișiere sau tabele proprii.
- **Conturi demo** (`DEMO_SEED=1`): un fan, un părinte cu copil minor, un artist și un organizator. Parola e în `DEMO_PASSWORD`, nu în repo.

## Montajul de la poartă

Petru a construit poarta: un Arduino UNO cu cititor RFID și barieră laser, un ATmega pentru LED-uri și buzzer și un ESP32 cu WiFi, care trimite evenimentele (`intrat`, `iesit`, `trecere_fara_scanare`). Detaliile sunt în `hardware/README.md`.

- **Backend-ul nostru primește exact cererea plăcii** (`POST /rest/v1/gate_events`), deci firmware-ul nu se schimbă. Aplicația nu folosește Supabase.
- **Placa trimite numele de pe brățară,** nu un cod de bilet. Contul se găsește după brățara legată de el.
- **Simulatorul `/poarta`** trimite aceeași cerere din browser: e plasa de siguranță pentru demo și felul în care testează toți fără hardware.

În frontend: `useAuth()` pentru omul logat și funcțiile din `src/api/client.ts`. Nu scrie fetch-uri proprii.

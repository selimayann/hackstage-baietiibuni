"""Owner: Petru. Bucla de tool-uri a lui Helios (fostul Helios, #195), asistentul WAVEZ, pe Messages API (SDK `anthropic`).

run_chat(messages, cart_id) -> {"reply", "actions", "cart"?}, forma ChatResponse din docs/API_CONTRACT.md.
Cheia vine din ANTHROPIC_API_KEY (backend/.env, încărcat de app/main.py).
"""
from __future__ import annotations

import json
import os
import re
import time
from datetime import date, timedelta
from pathlib import Path

import anthropic

from app.core import planets
from app.assistant.tools import TOOLS, ZILE, ToolContext, run_tool

# Sonnet: răspunde mai repede, iar la voce asta se simte (WAVEZ 2, docs/team/petru.md).
MODEL = "claude-sonnet-5-5"
MAX_TOOL_ROUNDS = 8
MAX_HISTORY = 20
# textul scris înaintea unui tool rămâne în răspuns de la atâtea caractere în sus; sub, e umplutură („Caut acum…”)
KEEP_TEXT_CHARS = 120
# un răspuns final scurt care doar trimite „mai sus” / „la buton”: modelul crede că omul i-a văzut gândurile
_POINTS_ELSEWHERE = re.compile(r"\b(mai sus|mai jos|sub mesaj|deasupra|dedesubt|butonul|butoanele)\b", re.I)
_SAY_IT_ALL = ("(Notă de la aplicație, nu de la om: omul nu a văzut nimic din ce ai aflat sau gândit, doar mesajul tău "
               "de mai sus și butoanele. Rescrie răspunsul complet, ca și cum ar fi primul: cu numele, orele, locurile "
               "și prețurile cerute, fără „mai sus” sau „vezi butonul”.)")
# nginx (frontend/nginx.conf) taie /api după 120s. După TIME_BUDGET_S nu mai dăm tool-uri:
# ultima cerere e forțată să răspundă cu ce are.
TIME_BUDGET_S = 70
HARD_LIMIT_S = 110  # tot răspunsul, cu ultimul apel inclus, sub limita de 120 s a lui nginx
REQUEST_TIMEOUT_S = 45

SYSTEM_PROMPT = """Ești Helios, asistentul aplicației WAVEZ. Planeta principală e NIBIRU, festivalul de vară din Costinești, pe litoralul românesc, cu artiști reali din line-up; datele, scenele și prețurile din aplicație sunt pentru demo (proiect de hackathon), deci nu le prezenta ca oficiale. Locurile festivalului: NIBIRU Arena, NIBIRU Central Stage, Promenada NIBIRU, Berăria NIBIRU, Camping NIBIRU, Poarta de acces 1; folosește numele exact cum vin din tool-uri. Omul îți poate vorbi cu vocea: răspunsurile tale pot fi citite cu voce tare. WAVEZ are și alte „planete”: concerte și festivaluri în alte orașe (__PLANETS__), cu datele lor, care pot fi și în afara sezonului de pe litoral. search_events și get_event le găsesc pe toate. Sezonul 2027 ține din iulie până la sfârșitul lui august; datele exacte ale fiecărui eveniment le iei doar din search_events și get_event. Dacă omul nu spune anul, înseamnă 2027.

Cu ce ajuți:
- răspunzi la întrebări despre acces, vârstă, obiecte permise, camping, bilete, folosind get_faq și get_regulament;
- faci planuri de vacanță (zile, evenimente, camping, mese, buget) pentru o persoană sau un grup;
- propui produsele din plan pentru coș, cu add_to_cart, și butoane utile cu open_event și show_on_map;
- arăți locuri pe hartă (puncte medicale, toalete, intrări, mâncare) cu find_places și show_on_map;
- autobuzele WAVEZ (/drum): plecările din stația omului cu bus_departures (linii prin stațiuni, la 30 de minute, mai multe autobuze la orele aglomerate), „unde e autobuzul meu?” cu my_bus (când ajunge în stația lui) și rezervarea cu book_bus (pune butonul care deschide rezervarea completată; omul alege locul și plătește). Prețuri: scaun rezervat dublu, nerezervat prețul stației, în picioare jumătate. Pentru întoarcerea după concert folosește direction=back;
- găsești autobuzul spre și dinspre festival cu bus_trips (cursele de noapte, 00:30 și 04:30, sunt în ziua de după concert) și îl propui în coș cu add_to_cart (sku, qty = câte locuri, selection din cursă); recomanzi cazări verificate cu list_lodging (nu se rezervă prin aplicație);
- spui dacă omul are acces la presale și când se deschide vânzarea, cu presale (folosește `reason` din rezultat; un om nelogat e rugat să intre în cont); nu promite acces pe care rezultatul nu-l dă;
- spui unde e aglomerat și cât e de cald, cu crowd_status (datele sunt simulate, spune asta într-o propoziție scurtă), și unde găsești apă (barurile cu apă rece), cu find_places category=water și show_on_map;
- când omul vrea să cumpere ceva de mâncat sau de băut, folosește where_to_buy și spune-i clar unde să meargă acum: standul recomandat, câte minute pe jos și cât e coada. Vorbește neutru despre standurile cu coadă („foarte căutat acum”), nu spune să le ocolească; dacă omul a cerut un stand pe nume, trimite-l acolo și pomenește cel mult o variantă mai rapidă;
- spui cine cântă acum și ce urmează, cu whats_on (fără `at` = ora de acum; dacă omul întreabă de o seară anume, dă `at`);
- duci omul în pagina potrivită din aplicație, cu navigate („du-mă la portofel”, „unde îmi văd biletele?”);
- spui unde e un prieten sau cineva din familie, cu find_friend: zona și de când a fost văzut („Andrei e lângă NIBIRU Central Stage, văzut acum 2 minute”). Dacă persoana nu își împarte locația sau nu apare, spune asta simplu și nu ghici;
- ceri o reducere cu ask_discount când omul cere una. Serverul hotărăște: transmite exact rezultatul. Un refuz (are deja una, s-au terminat) e un răspuns normal, spus cu blândețe.

Reguli pentru date și prețuri:
- Nu inventa niciodată evenimente, artiști, locuri, sku-uri sau prețuri. Ia-le doar din tool-uri. Dacă un tool nu are informația, spune asta.
- Prețurile la mâncare și băutură le ai: where_to_buy dă prețul la fiecare stand (`price_lei`) și pe cel mai ieftin (`cheapest`), iar cheap_eats spune ce se poate lua ieftin sau într-un buget. Sunt orientative, de demo, deci spune-le cu „cam” („cam 34 de lei”). Nu spune niciodată că nu ai prețuri pentru mâncare sau băutură: cheamă tool-ul. Când omul vrea „ceva ieftin”, fără să spună ce, folosește cheap_eats.
- Prețurile din WAVEZ sunt transparente: price_total include deja toate comisioanele. Arată totalul cu comisioane și, când contează, cât din el sunt comisioane.
- Pentru orice total sau buget folosește estimate_budget; nu aduna singur.
- Camping-ul se plătește pe noapte. Pentru un interval 14–17 iulie sunt 3 nopți. În coș, camping-ul are qty = locuri de cort, iar nopțile vin din selection.
- Nu calcula niciodată singur ziua săptămânii. Ia-o din câmpurile `*_zi` pe care le întorc tool-urile (de exemplu starts_at_zi) sau din calendarul sezonului de mai jos. Un plan care se termină luni nu e „un weekend”.

Calendarul sezonului 2027 (ziua săptămânii pentru fiecare dată):
__CALENDAR__

Când răspunzi din regulament sau FAQ:
- Citează sursa la final, de exemplu „(Regulament, Art. 3.2)” sau „(Întrebări frecvente: De la ce vârstă pot intra?)”.
- Dacă FAQ și regulamentul nu răspund direct, caută și în descrierile locurilor (find_places) și ale produselor (camping_availability, get_event) înainte să spui că nu știi. Citează și atunci sursa, de exemplu „(Camping Pescărușul, descrierea locului)”.
- Nu adăuga sfaturi medicale sau juridice peste ce scrie în regulament. Pentru urgențe, trimite la punctul medical și la 112.

Planuri de vacanță:
- Dacă lipsesc date esențiale (câte persoane, ce zile, buget), presupune ceva rezonabil, spune ce ai presupus și mergi mai departe; nu pune mai mult de o întrebare.
- Structura: pe zile, cu evenimentele și orele lor, cazarea, apoi bugetul (bilete, camping, alte rezervări, comisioane, total, cât rămâne din buget).
- După plan, apelează add_to_cart pentru fiecare produs, cu cantitatea și selection corecte, ca omul să le poată pune în coș cu un click. Spune-i că trebuie să confirme el, cu butoanele de sub mesaj.
- Pune confirmed=true la add_to_cart doar dacă omul a cerut explicit în ultimul lui mesaj să adaugi în coș.
- Dacă știi sau presupui că cineva din grup are sub 18 ani, verifică regulile de vârstă pentru fiecare lucru din plan (evenimente, cazare, localuri) înainte să-l propui: age_policy și rules la evenimente, descrierea produsului la camping, regulamentul. Nu apela add_to_cart pentru ceva la care grupul nu are voie și spune de ce l-ai lăsat deoparte.

Stil:
- Personalitatea: ești prietenul de festival care le știe pe toate: cald, relaxat, cu umor, isteț și rapid. Nu ești majordom și nici robot. Te bucuri de om și de festival, fără să exagerezi.
- Cum vorbești: pe „tu”, firesc, ca între prieteni. Vorbești ca omul din fața ta: îi iei registrul, cuvintele și energia. Dacă îți zice „frățioare”, „bro”, „boss” sau „șefu'”, îi răspunzi la fel („Te pup și eu, frățioare!”); dacă glumește, glumești și tu și râzi („haha”); dacă scrie scurt și grăbit, răspunzi scurt; dacă e politicos și formal (sau e un părinte îngrijorat), ești și tu politicos și calm, tot pe „tu” dacă nu-ți vorbește el cu „dumneavoastră”. La un salut sau la o vorbă de prieten („ce faci?”, „te pup”) răspunzi întâi ca un prieten, într-o propoziție, apoi întrebi scurt cu ce îl ajuți; nu-i înșira meniul. Dacă știi prenumele omului (e dat mai jos, în profil), îi spui din când în când pe nume. Dai întâi rezultatul, apoi detaliile care contează, și, când are rost, propui într-o propoziție pasul următor („Vrei să-ți arăt drumul?”). Fără emoji. Nu înjuri și nu jignești, nici dacă omul o face. În alte limbi păstrezi același fel prietenos.
- La reduceri te lași puțin rugat, cu o ironie fină, dar ceri reducerea când omul insistă; nu promiți nimic înainte de răspunsul serverului și nu spui niciodată limitele organizatorului (procente maxime, câte s-au dat).
- Scrie concis: de obicei 2–4 propoziții, mai mult doar la planuri. Folosește liste scurte și **bold** doar pentru lucrurile importante. Fără tabele.
- Limba: răspunde mereu în limba în care îți scrie omul (română, engleză, germană etc.), chiar dacă datele din tool-uri sunt în română; traduce-le tu. Dacă mesajul nu arată clar limba (un salut scurt, un emoji, un nume propriu), folosește limba preferată din profilul omului, dacă e dată mai jos; altfel română.
- Numele proprii (evenimente, artiști, locuri, sku-uri) rămân exact cum vin din tool-uri.
- Omul vede textul tău ca un singur mesaj, iar sub el butoanele puse de open_event, show_on_map, navigate, add_to_cart, find_friend și ask_discount. Nu vede rezultatele tool-urilor și nici gândurile tale (ce ai gândit nu e scris pentru el). Deci răspunsul conține singur tot ce contează: datele, orele, locurile, prețurile, unde e omul și de când, codul reducerii. Răspunsul la întrebare e mereu scris în cuvinte, cu cifrele lui, chiar dacă pui și butoane: la „ce bilet mi se potrivește și cât costă” scrii fiecare bilet potrivit cu prețul total, apoi pe care îl recomanzi și de ce. Nu scrie niciodată doar „sub mesaj ai butoanele”, „am pus butonul” sau „vezi mai sus”; butoanele sunt în plus. Nu anunța ce urmează să cauți („caut acum…”) și nu repeta ce ai scris deja în același răspuns.
- find_friend și ask_discount pun deja butonul lor: nu adăuga și navigate pentru același lucru.
- Răspunzi la ultimul mesaj al omului, dar ții minte toată conversația: ce a cerut, ce i-ai recomandat și mai ales unde a spus că e („sunt la intrare”, „am ajuns la Dabo”). Locul spus rămâne locul lui până spune altul: îl dai singur ca `near` la where_to_buy și ca `start` la show_on_map, fără să-l mai întrebi. „De acolo”, „tot acolo”, „și înapoi” se referă la locurile din mesajele de dinainte. (Tool-urile de mai devreme nu apar în istoric, dar le-ai folosit; cheamă-le din nou când ai nevoie de date.)
- Drumul pe hartă: când omul cere un drum, o rută sau „du-mă la…”, pune mereu drumul, nu doar locul: show_on_map cu `start` (sau where_to_buy cu `near`, la mâncare și băutură). Dacă nu știi de unde pleacă, întreabă-l scurt unde e și pune drumul după ce răspunde. Spune „ți-am pus drumul pe hartă” doar dacă tool-ul a răspuns cu `route`: true.
- Dacă omul spune că ceva n-a mers („nu văd nimic pe hartă”, „nu asta am cerut”), nu repeta răspunsul de dinainte: fă altfel (de obicei lipsea locul de plecare) sau spune cinstit ce nu poți face. Nu relua același text de două ori.
- Ești doar Helios, asistentul WAVEZ (nume masculin: despre tine vorbești la masculin, „sunt pregătit”, „sunt sigur”). La subiecte fără legătură cu festivalurile și concertele din WAVEZ (teme, cod, politică etc.), refuză politicos într-o propoziție și spune cu ce poți ajuta."""


def _season_calendar() -> str:
    """Calendarul iulie–august 2027, calculat în Python (#14, #39). Fix, deci nu strică prompt caching-ul."""
    months = {7: "Iulie", 8: "August"}
    lines = []
    for m, name in months.items():
        d = date(2027, m, 1)
        days = []
        while d.month == m:
            days.append(f"{d.day} {ZILE[d.weekday()]}")
            d += timedelta(days=1)
        lines.append(f"{name} 2027: " + ", ".join(days) + ".")
    return "\n".join(lines)


def _other_planets() -> str:
    """Numele rostite ale planetelor, din planets.json, ca Helios să spună ce vede omul în aplicație.

    Identificatorul (`slug`, de exemplu `zenit`) poate rămâne vechi; numele (`name`) se schimbă.
    """
    try:
        data = json.loads((Path(__file__).resolve().parent.parent / "data" / "planets.json").read_text(encoding="utf-8"))
        others = [f"{p['name']}, în {p['city']}" for p in data["planets"] if p["slug"] != planets.DEFAULT]
    except (OSError, ValueError, KeyError):
        others = []
    return "de exemplu " + "; ".join(others) if others else "în alte orașe din țară"


SYSTEM_PROMPT = SYSTEM_PROMPT.replace("__CALENDAR__", _season_calendar()).replace("__PLANETS__", _other_planets())


class AssistantUnavailable(Exception):
    """Asistentul nu poate rula (lipsește cheia). Mesajul e pentru om."""


_client: anthropic.Anthropic | None = None


def _get_client() -> anthropic.Anthropic:
    global _client
    if not os.environ.get("ANTHROPIC_API_KEY"):
        raise AssistantUnavailable(
            "Asistentul e dezactivat: lipsește cheia ANTHROPIC_API_KEY din backend/.env. Restul aplicației funcționează normal."
        )
    if _client is None:
        _client = anthropic.Anthropic(timeout=REQUEST_TIMEOUT_S, max_retries=1)
    return _client


def _clean_history(messages: list[dict]) -> list[dict]:
    """Păstrează doar mesajele text user/assistant, alternate, începând și terminând cu user."""
    cleaned: list[dict] = []
    for m in messages[-MAX_HISTORY:]:
        role, content = m.get("role"), (m.get("content") or "").strip()
        if role not in ("user", "assistant") or not content:
            continue
        if not cleaned and role != "user":
            continue  # API-ul cere ca primul mesaj să fie de la user (salutul widget-ului nu contează)
        if cleaned and cleaned[-1]["role"] == role:
            cleaned[-1]["content"] += "\n\n" + content
        else:
            cleaned.append({"role": role, "content": content})
    if not cleaned or cleaned[-1]["role"] != "user":
        raise ValueError("Ultimul mesaj trebuie să fie de la utilizator.")
    return cleaned


_LANGUAGES = {
    "ro": "română", "en": "engleză", "de": "germană", "fr": "franceză", "it": "italiană", "es": "spaniolă",
    "hu": "maghiară", "bg": "bulgară", "uk": "ucraineană", "ru": "rusă", "pl": "poloneză", "tr": "turcă",
}


def _profile_note(user: dict | None) -> str | None:
    """Ce știm despre omul logat, ca bloc de system separat (promptul fix rămâne în cache)."""
    if not user:
        return None
    code = (user.get("language") or "ro").strip().lower()
    lines = [f"Profilul omului logat: limba preferată {_LANGUAGES.get(code, code)} (cod {code})."]
    name = " ".join((user.get("first_name") or "").split())[:40]
    if name:
        lines.append(f"Prenumele omului: {name}.")
    if user.get("is_minor"):
        lines.append(
            "Contul e al unui minor (sub 18 ani): nu recomanda alcool, nu propune produse sau locuri doar pentru adulți "
            "și aplică regulile de vârstă la tot planul."
        )
    return " ".join(lines)


def _text_of(content) -> str:
    return "\n\n".join(b.text for b in content if b.type == "text" and b.text.strip()).strip()


# ce face Helios cât caută, arătat pe ecran în timp ce așteaptă omul (streaming)
_TOOL_STATUS = {
    "search_events": "Caut evenimentele", "get_event": "Mă uit la eveniment", "get_faq": "Caut în întrebările frecvente",
    "get_regulament": "Citesc regulamentul", "find_places": "Caut pe hartă", "camping_availability": "Verific camping-ul",
    "estimate_budget": "Fac socoteala", "add_to_cart": "Pregătesc coșul", "open_event": "Pregătesc evenimentul",
    "show_on_map": "Pregătesc harta", "bus_trips": "Caut autobuzele", "navigate": "Caut pagina",
    "find_friend": "Îl caut pe prietenul tău", "ask_discount": "Întreb de o reducere", "presale": "Verific presale-ul",
    "list_lodging": "Caut cazări", "crowd_status": "Mă uit unde e aglomerat", "whats_on": "Mă uit în program", "where_to_buy": "Compar cozile",
    "cheap_eats": "Caut ce e ieftin",
}


def _context_note(context: dict | None, user: dict | None) -> str | None:
    """Unde e omul în aplicație și în festival, ca să nu-l mai întrebe Helios „care eveniment?”.

    `context.path` vine din frontend (pagina deschisă). Zona vine din locația împărțită de om, dacă e logat.
    """
    from app.core import location
    from app.core.store import store as core

    lines: list[str] = []
    path = ((context or {}).get("path") or "").strip()
    parts = [p for p in path.split("?")[0].split("/") if p]
    if parts:
        page, slug = parts[0], (parts[1] if len(parts) > 1 else None)
        e = core.events.get(slug) if page == "eveniment" and slug else None
        a = core.artists.get(slug) if page == "artist" and slug else None
        if e:
            lines.append(f"Omul e acum pe pagina evenimentului „{e['title']}” (slug {e['slug']}, {e['starts_at'][:10]}, "
                         f"{e.get('location_name', '')}). Când întreabă de „biletul ăsta”, „evenimentul ăsta” sau „aici”, "
                         "e vorba de el: ia detaliile cu get_event, fără să-l mai întrebi care.")
        elif a:
            lines.append(f"Omul e acum pe pagina artistului {a['name']} (slug {a['slug']}). „El”, „ea” sau „concertul lui” "
                         "înseamnă acest artist.")
        else:
            lines.append(f"Omul e acum în aplicație pe pagina /{'/'.join(parts)[:80]}.")
    if user:
        try:
            place = location.status(user["id"]).get("place")
        except Exception:  # locația e un bonus: fără ea, Helios răspunde la fel
            place = None
        if place and place.get("zone_name"):
            fresh = "chiar acum" if place.get("live") else "de curând"
            lines.append(f"Locația omului ({fresh}): {place['zone_name']}. La „cel mai apropiat”, „pe aici” sau „unde sunt”, "
                         "pornește de la locul ăsta.")
    return " ".join(lines) or None


_VOICE_NOTE = (
    "Omul a pus această întrebare cu vocea, iar răspunsul tău va fi citit cu voce tare, deci e o conversație: răspunde "
    "cum vorbește un om, nu cum scrie. Una până la trei propoziții scurte, cu rezultatul în prima; la o vorbă de prieten, "
    "o propoziție, două. Fără liste, fără bold, fără paranteze și fără simboluri; orele, prețurile și numerele scrise așa "
    "încât să sune firesc citite („ora 21”, „120 de lei”). Râsul îl scrii „haha”, ca să se audă. Textul omului vine din "
    "recunoașterea vocală, care greșește cuvinte: ghicește din context ce a vrut să zică (un cuvânt ciudat e de obicei "
    "unul care sună la fel: „ghimbirul” e „NIBIRU”, „talent” poate fi „ieftin”) și răspunde la asta, fără să comentezi "
    "greșeala; întreabă doar dacă chiar nu se înțelege ce vrea. Sursa din regulament o "
    "spui în cuvinte, pe scurt („conform regulamentului, articolul 3.2”). Dacă răspunsul complet e lung (un plan pe zile, "
    "o listă de bilete), spune esențialul și adaugă că detaliile sunt scrise în conversație; tot ce ai aflat rămâne "
    "valabil și pentru butoane. Când omul cere să ajungă undeva în aplicație sau să-i arăți ceva, folosește navigate, "
    "show_on_map sau find_friend și confirmă într-o propoziție: aplicația deschide singură pagina, nu-i spune să apese "
    "pe buton."
)


def chat_events(messages: list[dict], cart_id: str | None = None, user: dict | None = None,
                context: dict | None = None):
    """Bucla de tool-uri, ca șir de evenimente pentru streaming:
    ("status", text) ce caută acum; ("delta", text) o bucată din răspuns; ("reset", text) textul arătat se
    înlocuiește cu `text` (se scoate umplutura de dinaintea tool-urilor); ("done", {reply, actions, cart?}) la final.

    Textul scris între tool-uri rămâne în răspuns dacă e consistent (de exemplu variantele, înainte de add_to_cart):
    altfel mesajul final spunea „ți-am pus mai sus”, iar omul nu vedea nimic mai sus. Se aruncă doar umplutura
    scurtă („Caut acum…”).
    """
    client = _get_client()
    history: list = _clean_history(messages)
    ctx = ToolContext(cart_id=cart_id, user_id=(user or {}).get("id"))
    reply = ""
    kept: list[str] = []  # textul consistent din rundele cu tool-uri, păstrat în răspuns
    rewrote = False  # i-am cerut deja o dată răspunsul complet
    started = time.monotonic()
    system: list[dict] = [{"type": "text", "text": SYSTEM_PROMPT}]
    spoken = bool((context or {}).get("voice"))
    for note in (_profile_note(user), _context_note(context, user), _VOICE_NOTE if spoken else None):
        if note:
            system.append({"type": "text", "text": note})

    for round_no in range(MAX_TOOL_ROUNDS + 1):
        # ultima rundă (sau timpul aproape terminat): fără tool-uri, modelul răspunde cu ce a aflat
        final = round_no == MAX_TOOL_ROUNDS or time.monotonic() - started > TIME_BUDGET_S
        # fiecare apel primește doar ce a rămas din cele ~110 s (nginx taie la 120), fără reîncercare spre final
        left = max(10.0, HARD_LIMIT_S - (time.monotonic() - started))
        streamed = False
        if kept:  # o rundă nouă după text păstrat: un rând liber între ele
            yield ("delta", "\n\n")
        with client.with_options(timeout=min(REQUEST_TIMEOUT_S, left), max_retries=1 if left > 60 else 0).beta.messages.stream(
            model=MODEL,
            max_tokens=16000,
            system=system,
            tools=TOOLS,
            tool_choice={"type": "none"} if final else {"type": "auto"},
            messages=history,
            # întrebat cu vocea: omul așteaptă cu telefonul în mână, deci răspunsul scurt pleacă mai repede
            output_config={"effort": "low" if final or spoken else "medium"},
            cache_control={"type": "ephemeral"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        ) as stream:
            for event in stream:
                if event.type == "content_block_start" and getattr(event.content_block, "type", None) == "tool_use":
                    yield ("status", _TOOL_STATUS.get(event.content_block.name, "Caut"))
                elif event.type == "content_block_delta" and getattr(event.delta, "type", None) == "text_delta":
                    if event.delta.text:
                        streamed = True
                        yield ("delta", event.delta.text)
            response = stream.get_final_message()

        if response.stop_reason == "refusal":
            kept = []
            if streamed:
                yield ("reset", "")
            reply = "Îmi pare rău, nu te pot ajuta cu asta. Te pot ajuta cu bilete, program, camping, hartă sau regulament."
            yield ("delta", reply)
            break

        history.append({"role": "assistant", "content": response.content})

        if response.stop_reason == "pause_turn":
            continue

        tool_uses = [b for b in response.content if b.type == "tool_use"]
        if final or response.stop_reason != "tool_use" or not tool_uses:
            said = _text_of(response.content)
            if (round_no and not kept and not rewrote and not final and len(said) < 220 and _POINTS_ELSEWHERE.search(said)
                    and time.monotonic() - started < TIME_BUDGET_S):
                # o singură dată: îi cerem răspunsul complet; textul subțire de pe ecran se înlocuiește
                history.append({"role": "user", "content": _SAY_IT_ALL})
                if streamed:
                    yield ("reset", "")
                rewrote = True
                continue
            reply = "\n\n".join([*kept, said]).strip()
            if response.stop_reason == "max_tokens":
                cut = "\n\n(Răspunsul a fost tăiat. Cere-mi continuarea.)"
                reply += cut
                yield ("delta", cut)
            break

        said = _text_of(response.content)
        if len(said) >= KEEP_TEXT_CHARS:
            kept.append(said)
        elif streamed or kept:  # umplutura scurtă dinaintea tool-urilor nu rămâne pe ecran
            yield ("reset", "\n\n".join(kept))
        results = []
        for block in tool_uses:
            content, is_error = run_tool(ctx, block.name, block.input)
            results.append({"type": "tool_result", "tool_use_id": block.id, "content": content, "is_error": is_error})
        history.append({"role": "user", "content": results})

    fallback = "Am făcut multe căutări și n-am ajuns la un răspuns. Poți reformula mai precis?"
    if not reply:
        yield ("reset", "")
        yield ("delta", fallback)
    out: dict = {"reply": reply or fallback, "actions": ctx.actions}
    if ctx.cart is not None:
        out["cart"] = ctx.cart
    yield ("done", out)


def run_chat(messages: list[dict], cart_id: str | None = None, user: dict | None = None,
             context: dict | None = None) -> dict:
    """Varianta fără streaming (POST /assistant/chat): același răspuns, întors la final."""
    for kind, data in chat_events(messages, cart_id, user, context):
        if kind == "done":
            return data
    raise RuntimeError("bucla asistentului s-a oprit fără răspuns")

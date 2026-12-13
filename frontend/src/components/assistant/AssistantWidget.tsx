// Owner: Petru. Task: docs/team/petru.md (preluat de Robert, apoi de Denis, 13 dec: aspectul și „fără semnal”)
// Bula de chat montată în Layout, pe toate paginile. Pe telefon e o foaie aproape cât ecranul, pe calculator un panou
// lat în dreapta. Când se deschide, Helios propune singur: ce e important acum (aglomerație, concertul care începe),
// întrebări potrivite paginii și ce știe și fără semnal. După fiecare răspuns propune următorii pași.
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUp, Check, Loader2, MapPin, Mic, Percent, RotateCcw, ShoppingCart, Sparkles, Ticket, UserRound, WifiOff, X } from 'lucide-react'
import { ApiError, chatStream, getHeliosNudge, getLive, type HeliosShowNudge } from '../../api/client'
import type { AssistantAction, ChatMessage, LiveStatus, User } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { useCart } from '../../state/CartContext'
import { BRAND } from '../../brand'
import RichText from './RichText'
import { ASSISTANT_NAME, actionTarget, type ZirkaAction } from './zirka'
import { speakable, useZirkaVoice } from './useZirkaVoice'
import ZirkaOrb, { HeliosMark, type ZirkaOrbState } from './ZirkaOrb'
import { isOffline, nextPrompts, offlineAnswer, warmOffline } from './offline'
import { FollowUps, OfflineTiles } from './Suggestions'
import { usePressToTalk } from './pressToTalk'
import { useDockPosition } from './useDockPosition'
import { audioContext, earcon } from './earcon'
import { localCommand, wantsToGo } from './voiceCommands'
import { spokenStream } from './spokenStream'
import VoicePicker from './VoicePicker'
import EventActionCard from './EventActionCard'
import { crowdNudge, pageNudge, showNudge, type Nudge } from './proactive'

const SPEECH_LANG: Record<string, string> = { ro: 'ro-RO', en: 'en-US', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', es: 'es-ES', hu: 'hu-HU' }

interface Turn extends ChatMessage {
  actions?: ZirkaAction[]
  error?: boolean
}

const STORAGE_KEY = 'assistant_history'
const GREETING: Turn = {
  role: 'assistant',
  content: `Bună ziua. Sunt ${ASSISTANT_NAME}, asistentul ${BRAND.name}. Vă fac un plan cu buget, vă găsesc prietenii, vă duc unde aveți nevoie în aplicație și răspund la întrebări din regulament.`,
}
// Câte mesaje trimitem serverului: el primește cel mult 50, fiecare de cel mult 4000 de caractere
const MAX_TURNS = 20
const MAX_CHARS = 4000

/** „Bună dimineața”, „Bună ziua” sau „Bună seara”, după ora de pe telefon. */
function hello(): string {
  const h = new Date().getHours()
  return h < 5 ? 'Bună seara' : h < 11 ? 'Bună dimineața' : h < 18 ? 'Bună ziua' : 'Bună seara'
}

/** Sugestiile de la început, după pagina pe care e omul și după cine e. Cel mult 4. */
function suggestionsFor(pathname: string, user: User | null): string[] {
  const s: string[] = []
  const page = pathname.split('/')[1] ?? ''
  if (page === 'eveniment' || page === 'artist') s.push('Ce bilete mai sunt și cât costă cu tot cu comisioane?', 'Cum ajung acolo cu autobuzul?')
  else if (page === 'harta' || page === 'locatie') s.push('Unde e cel mai apropiat punct medical?', 'Unde găsesc apă?')
  else if (page === 'prieteni' || page === 'familie') s.push('Unde e Andrei?', 'Unde ne întâlnim dacă ne pierdem?')
  else if (page === 'cos' || page === 'checkout') s.push('Îmi dai o reducere? Te rog frumos!', 'Ce bilet mi se potrivește mai bine?')
  else if (page === 'portofel' || page === 'puncte') s.push('Ce pot lua cu punctele mele?', 'Du-mă la portofel')
  else if (page === 'cazare' || page === 'transport') s.push('Ce cazare găsesc sub 300 de lei pe noapte?', 'Ce autobuze sunt spre festival?')
  if (user?.role === 'organizer') s.push('Câtă lume e acum la fiecare scenă?')
  s.push('Suntem 4 prieteni, 3 zile, buget 1500 lei de persoană, vrem rock și camping')
  if (user && !s.some((x) => x.includes('reducere'))) s.push('Îmi dai o reducere? Te rog frumos!')
  s.push('Ce am voie să aduc?', 'Unde e cel mai apropiat punct medical?')
  return [...new Set(s)].filter((x) => !(user?.first_name === 'Andrei' && x.includes('Andrei'))).slice(0, 4)
}

/** Istoricul fiecărui cont stă separat: după logout, următorul om nu vede conversația celui de dinainte. */
const storageKey = (userId: number | undefined) => `${STORAGE_KEY}:${userId ?? 'anon'}`

function loadHistory(userId?: number): Turn[] {
  try {
    const raw = sessionStorage.getItem(storageKey(userId))
    const parsed = raw ? (JSON.parse(raw) as Turn[]) : null
    return parsed && parsed.length ? parsed : [GREETING]
  } catch {
    return [GREETING]
  }
}

export default function AssistantWidget() {
  const [open, setOpen] = useState(false)
  const { user } = useAuth()
  const [turns, setTurns] = useState<Turn[]>(() => loadHistory(user?.id))
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  // streaming: ce caută Helios acum („Caut pe hartă”) și textul care vine, cât timp răspunde
  const [liveStatus, setLiveStatus] = useState<string | null>(null)
  const [liveText, setLiveText] = useState('')
  const [disabledReason, setDisabledReason] = useState<string | null>(null)
  const [done, setDone] = useState<Record<string, 'loading' | 'ok' | string>>({})
  // răspunsul nou apare treptat, ca scris (sare peste animație cu „mișcare redusă” sau la un clic pe el)
  const [reveal, setReveal] = useState<{ idx: number; n: number } | null>(null)
  const { cart, addItem, replaceCart } = useCart()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const bubbleRef = useRef<HTMLButtonElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  // bula se trage cu degetul oriunde pe margine; locul se ține minte
  const { dock, dragging, drag } = useDockPosition(dockRef, bubbleRef)
  // vorbit cu chatul închis (ținut apăsat pe bulă): ce a spus omul și ce a răspuns Helios, arătate lângă bulă
  const [talk, setTalk] = useState<{ q: string; a?: string; error?: boolean } | null>(null)
  const muted = useRef(false) // „taci”: răspunsul care încă vine nu mai e citit
  // fiecare întrebare are un număr; un răspuns întrerupt (omul a spus altceva peste el) nu mai schimbă nimic pe ecran
  const asked = useRef(0)
  const inFlight = useRef<AbortController | null>(null)

  // fără semnal: Helios spune ce poate face și răspunde din ce a salvat pe telefon
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  // câmpul de scris crește cu textul, rând cu rând, până la ~8 rânduri (pe telefon cel mult o treime din ecran)
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    const max = Math.min(220, Math.round(window.innerHeight * 0.34))
    el.style.height = `${Math.min(el.scrollHeight, max)}px`
    el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden'
  }, [input, open])

  useEffect(() => {
    if (!reveal) return
    const len = turns[reveal.idx]?.content.length ?? 0
    if (reveal.n >= len) {
      setReveal(null)
      return
    }
    const id = window.setTimeout(() => setReveal({ idx: reveal.idx, n: reveal.n + Math.max(3, Math.ceil(len / 120)) }), 16)
    return () => window.clearTimeout(id)
  }, [reveal, turns])

  // alt cont (login, logout): altă conversație
  const shownFor = useRef(user?.id)
  useEffect(() => {
    if (shownFor.current === user?.id) return
    shownFor.current = user?.id
    setTurns(loadHistory(user?.id))
    setDone({})
  }, [user?.id])

  useEffect(() => {
    if (shownFor.current !== user?.id) return // tocmai s-a schimbat contul: nu scriem conversația veche peste a lui
    sessionStorage.setItem(storageKey(user?.id), JSON.stringify(turns.filter((t) => !t.error)))
  }, [turns, user?.id])

  // Chatul rămâne lipit de ultimul mesaj: textul, butoanele și cartelele (care apar după text, iar pozele lor
  // se încarcă și mai târziu). Se dezlipește DOAR când omul derulează el în sus (rotiță, deget, tastatură),
  // nu la derulările noastre; se lipește la loc când trimite un mesaj sau coboară singur până jos.
  const pinned = useRef(true)
  // clicul de după o atingere poate ajunge pe fundalul abia apărut: în primele 400 ms fundalul nu închide
  const openedAt = useRef(0)
  useEffect(() => {
    if (open) openedAt.current = performance.now()
  }, [open])
  const turnsRef = useRef(turns)
  turnsRef.current = turns
  useEffect(() => {
    const list = listRef.current
    if (!open || !list) return
    // Degetul pe listă = omul citește: nu-l mai tragem la capăt până nu ridică degetul și nu rămâne jos de tot.
    // (Înainte, soarele animat din mesaje schimba atribute la fiecare cadru, iar lista sărea înapoi la capăt:
    // după ce derulai până jos, nu mai puteai urca.)
    let touching = false
    let ours = false // derularea pornită de noi nu contează ca derulare a omului
    const nearBottom = () => list.scrollHeight - list.scrollTop - list.clientHeight < 60
    const toBottom = () => {
      if (!pinned.current || touching) return
      ours = true
      list.scrollTop = list.scrollHeight
      requestAnimationFrame(() => (ours = false))
    }
    const stick = () => {
      toBottom()
      requestAnimationFrame(toBottom) // după ce s-a așezat pagina
    }
    // doar după ce omul a întrebat ceva: cu salutul singur, lista nu se lipește niciodată de capăt
    const repin = () => {
      pinned.current = turnsRef.current.length > 1 && nearBottom()
    }
    const onTouchStart = () => {
      touching = true
      pinned.current = false
    }
    const onTouchEnd = () => {
      touching = false
      window.setTimeout(repin, 400) // după alunecarea de după deget
    }
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) pinned.current = false
      else requestAnimationFrame(repin)
    }
    const onScroll = () => {
      if (!ours && !touching) repin()
    }
    const mo = new MutationObserver(stick)
    mo.observe(list, { childList: true, subtree: true, characterData: true })
    const ro = new ResizeObserver(stick)
    ro.observe(list)
    for (const el of Array.from(list.children)) ro.observe(el)
    const watchNew = new MutationObserver(() => Array.from(list.children).forEach((el) => ro.observe(el)))
    watchNew.observe(list, { childList: true })
    list.addEventListener('wheel', onWheel, { passive: true })
    list.addEventListener('touchstart', onTouchStart, { passive: true })
    list.addEventListener('touchend', onTouchEnd, { passive: true })
    list.addEventListener('touchcancel', onTouchEnd, { passive: true })
    list.addEventListener('scroll', onScroll, { passive: true })
    list.addEventListener('load', stick, true) // pozele cartelelor (load nu urcă, deci pe captură)
    pinned.current = turnsRef.current.length > 1 // doar salutul: omul vede propunerile de sus, nu sare la capăt
    stick()
    return () => {
      mo.disconnect()
      ro.disconnect()
      watchNew.disconnect()
      list.removeEventListener('wheel', onWheel)
      list.removeEventListener('touchstart', onTouchStart)
      list.removeEventListener('touchend', onTouchEnd)
      list.removeEventListener('touchcancel', onTouchEnd)
      list.removeEventListener('scroll', onScroll)
      list.removeEventListener('load', stick, true)
    }
  }, [open])

  // Pe telefon (deget, nu mouse) câmpul NU ia focus la deschidere: tastatura ar acoperi jumătate din foaie și propunerile.
  const touch = () => window.matchMedia('(pointer: coarse)').matches
  useEffect(() => {
    if (open && !touch()) inputRef.current?.focus()
  }, [open])

  // Telefon: cât e foaia deschisă, pagina din spate nu se derulează; iar când apare tastatura, foaia urcă deasupra ei
  // și se scurtează (pe iPhone, `dvh` nu scade la tastatură; `visualViewport` arată cât a mai rămas din ecran).
  const [kb, setKb] = useState<{ bottom: number; height: number } | null>(null)
  useEffect(() => {
    if (!open || !window.matchMedia('(max-width: 639px)').matches) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const vv = window.visualViewport
    const fit = () => {
      if (!vv) return
      const bottom = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
      setKb(bottom > 80 ? { bottom, height: Math.round(vv.height - 8) } : null)
    }
    vv?.addEventListener('resize', fit)
    vv?.addEventListener('scroll', fit)
    fit()
    return () => {
      document.body.style.overflow = prev
      vv?.removeEventListener('resize', fit)
      vv?.removeEventListener('scroll', fit)
      setKb(null)
    }
  }, [open])

  // Telefon: răspunsul lung se citește de la început. Când a venit tot, lista urcă la începutul lui (nu la capăt).
  useEffect(() => {
    const list = listRef.current
    if (busy || reveal || !open || !list || turns[turns.length - 1]?.role !== 'assistant' || turns.length < 2) return
    const el = [...list.querySelectorAll<HTMLElement>('[data-turn="assistant"]')].pop()
    if (!el || el.offsetHeight < list.clientHeight * 0.6) return
    pinned.current = false
    requestAnimationFrame(() =>
      list.scrollTo({ top: list.scrollTop + el.getBoundingClientRect().top - list.getBoundingClientRect().top - 12 }),
    )
  }, [busy, reveal, open, turns])

  // Helios vorbește primul: o avertizare din /live sau o întrebare potrivită paginii, lângă bulă
  const [live, setLive] = useState<LiveStatus | null>(null)
  const [show, setShow] = useState<HeliosShowNudge | null>(null)
  const [bus, setBus] = useState<Nudge | null>(null)
  const [seenNudges, setSeenNudges] = useState<string[]>(() => JSON.parse(sessionStorage.getItem('helios-vazute') ?? '[]') as string[])
  useEffect(() => {
    if (open) return
    let alive = true
    const load = () => {
      getLive().then((l) => alive && setLive(l)).catch(() => {})
      getHeliosNudge()
        .then((n) => {
          if (!alive) return
          setShow(n.show)
          setBus(n.bus ? { ...n.bus, urgent: true } : null) // autobuzul tău vine: pe primul loc
        })
        .catch(() => {})
    }
    load()
    const t = window.setInterval(load, 30000)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [open])
  // întâi autobuzul tău, apoi siguranța (aglomerația), apoi concertul care începe, apoi întrebarea paginii
  const nudge = [bus, crowdNudge(live), showNudge(show)].find((n) => n && !seenNudges.includes(n.id)) ?? pageNudge(pathname)
  // pe telefon, oferta lui Helios apare lângă bulă o singură dată pe vizită (prima pagină, alta decât Acasă) și se
  // retrage după 9 secunde: la fiecare pagină ar acoperi conținutul. Avertizările urgente apar mereu; pe calculator, mereu.
  const hintOnce = () => pathname !== '/' && !sessionStorage.getItem('helios-eticheta')
  const [hintFresh, setHintFresh] = useState(hintOnce)
  useEffect(() => {
    if (!hintOnce()) return setHintFresh(false)
    setHintFresh(true)
    const t = window.setTimeout(() => {
      setHintFresh(false)
      sessionStorage.setItem('helios-eticheta', '1')
    }, 9000)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])
  const takeNudge = () => {
    if (!nudge) return setOpen(true)
    const seen = [...seenNudges, nudge.id]
    setSeenNudges(seen)
    sessionStorage.setItem('helios-vazute', JSON.stringify(seen))
    setOpen(true)
    void sendRef.current(nudge.prompt)
  }

  // Alt+H (Helios) deschide și închide chatul de oriunde; „/” și Ctrl+K sunt ale căutării
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.code !== 'KeyH') return
      e.preventDefault()
      setOpen((o) => !o)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // cât e semnal, Helios își salvează pe telefon ce-i trebuie ca să răspundă și fără rețea
  useEffect(() => {
    if (open && navigator.onLine) void warmOffline(!!user)
  }, [open, user])

  // Alte pagini (de ex. Acasă) deschid asistentul cu un mesaj pregătit:
  // window.dispatchEvent(new CustomEvent('assistant:open', { detail: { prompt } }))
  const sendRef = useRef<(text: string, spoken?: boolean) => Promise<void>>(async () => {})
  const voice = useZirkaVoice({
    lang: SPEECH_LANG[user?.language ?? 'ro'] ?? 'ro-RO',
    onFinal: (text) => void sendRef.current(text, true),
    instant: (text) => localCommand(text) !== null,
  })
  // bula din colț: atingere scurtă = deschide; ținut apăsat = ascultă, la ridicare trimite și răspunde cu vocea
  // (chatul NU se mai deschide: Helios răspunde cu vocea și scrie scurt lângă bulă; conversația rămâne în chat)
  const press = usePressToTalk({
    onTap: () => setOpen(true),
    onHold: () => {
      muted.current = true // omul vorbește peste Helios: răspunsul care încă vine rămâne scris, dar nu mai e citit
      earcon('listen')
      void voice.listen(true)
    },
    onRelease: () => {
      earcon('got')
      voice.release()
    },
    drag,
  })
  // chatul deschis: nu mai e nevoie de rezumatul de lângă bulă
  useEffect(() => {
    if (open) setTalk(null)
  }, [open])
  // rezumatul rămâne cât vorbește Helios și încă puțin după, apoi se retrage
  useEffect(() => {
    if (!talk?.a || voice.state === 'speaking' || voice.state === 'listening') return
    const t = window.setTimeout(() => setTalk(null), talk.error ? 5000 : 9000)
    return () => window.clearTimeout(t)
  }, [talk, voice.state])
  // microfonul n-a mers (blocat, n-a auzit nimic): omul află lângă bulă, nu doar în chat
  useEffect(() => {
    if (voice.error && !open) setTalk({ q: '', a: voice.error, error: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.error])
  useEffect(() => {
    const onOpen = (e: Event) => {
      const prompt = (e as CustomEvent<{ prompt?: string } | undefined>).detail?.prompt
      setOpen(true)
      if (prompt) void sendRef.current(prompt)
    }
    window.addEventListener('assistant:open', onOpen)
    return () => window.removeEventListener('assistant:open', onOpen)
  }, [])

  const [closing, setClosing] = useState(false)
  const close = () => {
    voice.stop() // închis: nu mai ascultă și nu mai vorbește pe ascuns
    if (closing) return
    setClosing(true)
    // panoul coboară, apoi dispare; butonul primește înapoi focusul
    const ms = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 170
    window.setTimeout(() => {
      setClosing(false)
      setOpen(false)
      requestAnimationFrame(() => bubbleRef.current?.focus())
    }, ms)
  }

  async function send(text: string, spoken = false) {
    const content = text.trim()
    if (!content) return
    // comenzile simple spuse cu vocea („du-mă la hartă”, „înapoi”, „taci”) se fac pe loc, fără server
    const cmd = spoken ? localCommand(content) : null
    if (cmd) {
      if (cmd.stop) {
        muted.current = true
        voice.stop()
      }
      if (cmd.close) close()
      if (cmd.path) navigate(cmd.path)
      if (cmd.back) navigate(-1)
      if (cmd.reply) {
        // cât Helios încă răspunde la altceva, conversația e a acelui răspuns: comanda se face, dar nu se mai scrie
        if (!busy) setTurns([...turns.filter((t) => !t.error), { role: 'user', content }, { role: 'assistant', content: cmd.reply }])
        if (!open) setTalk({ q: content, a: cmd.reply })
        voice.speak(cmd.reply)
      } else setTalk(null)
      return
    }
    if (disabledReason) return
    if (busy && !spoken) {
      setInput(content) // Helios încă răspunde: întrebarea venită de pe altă pagină așteaptă în câmp, nu se pierde
      return
    }
    // spusă cu vocea peste un răspuns care încă vine: Helios se oprește și răspunde la ce i s-a spus acum
    inFlight.current?.abort()
    const abort = new AbortController()
    inFlight.current = abort
    const mine = ++asked.current
    const current = () => mine === asked.current
    const next: Turn[] = [...turns.filter((t) => !t.error), { role: 'user', content }]
    pinned.current = true // a întrebat ceva: îi arătăm răspunsul, oricât ar fi urcat înainte
    setTurns(next)
    setInput('')
    setBusy(true)
    muted.current = false
    if (spoken && !open) setTalk({ q: content })
    try {
      // ultimele mesaje, începând cu unul de la om (salutul și răspunsurile foarte lungi nu blochează conversația)
      let recent = next.slice(-MAX_TURNS)
      while (recent.length > 1 && recent[0].role !== 'user') recent = recent.slice(1)
      let shownLive = false
      // întrebat cu vocea: citește răspunsul cât vine (dacă între timp omul n-a spus „taci”)
      const say = spoken ? spokenStream({ speak: (t, append) => !muted.current && voice.speak(t, append) }) : null
      const res = !navigator.onLine
        ? await offlineAnswer(content) // știm deja că nu e rețea: răspunde pe loc, fără să aștepte serverul
        : await chatStream(
        recent.map(({ role, content }) => ({ role, content: content.slice(0, MAX_CHARS) })),
        {
          cart_id: cart?.id,
          context: { path: pathname, voice: spoken }, // Helios știe pe ce pagină ești („biletul ăsta”) și că i s-a vorbit
          signal: abort.signal,
          onStatus: (st) => {
            if (!current()) return
            setLiveStatus(st)
            say?.onStatus()
          },
          onText: (t) => {
            if (!current()) return
            shownLive = shownLive || t.length > 0
            setLiveText(t)
            say?.onText(t)
          },
        },
      ).catch(async (e) => {
        if (!current() || !isOffline(e)) throw e
        setOnline(false)
        return offlineAnswer(content) // fără semnal: răspunde din ce a salvat pe telefon
      })
      if (!current()) return
      if (res.cart) replaceCart(res.cart)
      setTurns([...next, { role: 'assistant', content: res.reply, actions: res.actions }])
      // textul curs deja pe ecran nu se mai scrie încă o dată
      if (!shownLive && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) setReveal({ idx: next.length, n: 0 })
      say?.finish(res.reply) // întrebat cu vocea: răspunde cu vocea (restul, dacă a început deja)
      if (spoken) {
        setTalk((t) => t && { ...t, a: res.reply })
        // „du-mă la…”, „arată-mi…”: dacă răspunsul are un singur buton care duce undeva, Helios îl apasă singur
        const only = res.actions?.length === 1 ? res.actions[0] : null
        const to = only && only.type !== 'add_to_cart' && (only.type === 'navigate' || wantsToGo(content)) ? actionTarget(only) : null
        if (to) navigate(to)
      }
    } catch (e) {
      if (!current()) return // întrerupt de o întrebare nouă: ecranul e al ei
      const msg =
        e instanceof ApiError && e.status === 422
          ? 'Mesajul e prea lung. Scrie-l mai scurt sau începe o conversație nouă.'
          : e instanceof Error && e.message && !e.message.includes('[object')
            ? e.message
            : 'Ceva n-a mers. Încearcă din nou.'
      if (e instanceof ApiError && e.status === 503 && msg.includes('dezactivat')) setDisabledReason(msg)
      setTurns([...next, { role: 'assistant', content: msg, error: true }])
      if (spoken) setTalk((t) => t && { ...t, a: msg, error: true })
    } finally {
      if (current()) {
        inFlight.current = null
        setBusy(false)
        setLiveStatus(null)
        setLiveText('')
        // pe telefon tastatura se închide, ca răspunsul să se vadă întreg; pe calculator rămâi în câmp
        if (touch()) inputRef.current?.blur()
        else inputRef.current?.focus()
      }
    }
  }

  sendRef.current = send

  async function addToCart(key: string, a: Extract<AssistantAction, { type: 'add_to_cart' }>) {
    setDone((d) => ({ ...d, [key]: 'loading' }))
    try {
      await addItem(a.sku, a.qty, a.selection)
      setDone((d) => ({ ...d, [key]: 'ok' }))
    } catch (e) {
      setDone((d) => ({ ...d, [key]: e instanceof Error ? e.message : 'Nu s-a putut adăuga.' }))
    }
  }

  async function addAll(turnIdx: number, actions: ZirkaAction[]) {
    for (const [i, a] of actions.entries()) {
      const key = `${turnIdx}-${i}`
      if (a.type === 'add_to_cart' && done[key] !== 'ok') await addToCart(key, a)
    }
  }

  function runAction(turnIdx: number, i: number, a: ZirkaAction) {
    if (a.type === 'add_to_cart') return void addToCart(`${turnIdx}-${i}`, a)
    const to = actionTarget(a)
    if (to) navigate(to)
  }

  function reset() {
    setTurns([GREETING])
    setDone({})
    sessionStorage.removeItem(storageKey(user?.id))
    voice.stop()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send(input)
    }
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void send(input)
  }

  // „ascultă” are întâietate: omul poate vorbi peste un răspuns care încă vine
  const orbState: ZirkaOrbState = voice.state === 'listening'
    ? 'listening'
    : busy
      ? 'thinking'
      : voice.state === 'speaking'
        ? 'speaking'
        : voice.state === 'thinking'
          ? 'thinking'
          : 'idle'

  if (!open) {
    // pe telefon, în coș și la checkout butonul rotund ar acoperi butoanele din dreapta jos (#139)
    const formPage = /^\/(cos|checkout)(\/|$)/.test(pathname)
    const left = dock.side === 'left'
    const corner = left ? 'rounded-bl-md' : 'rounded-br-md' // colțul dinspre bulă
    return (
      <div
        ref={dockRef}
        onPointerDownCapture={() => audioContext()} // prima atingere pornește sunetul, ca vocea să aibă timbrul lui Helios
        data-side={dock.side}
        style={{ bottom: `min(calc(var(--bottom-nav-h, 0px) + 1rem + ${dock.lift}px), calc(100dvh - 9.5rem))` }}
        className={`helios-dock ${formPage ? 'max-lg:hidden ' : ''}fixed z-50 flex items-center gap-2 ${left ? 'left-4 flex-row-reverse' : 'right-4'}`}
      >
        {dragging ? null : voice.listening ? (
          // ține apăsat și vorbește: ce aude apare pe loc, fără să se deschidă chatul
          <div role="status" className={`helios-hud ${corner}`}>
            <span className="helios-hud-label">
              <LevelBars level={voice.level} />
              Vă ascult
            </span>
            <span className="helios-hud-text">{voice.transcript || 'Spuneți, vă ascult…'}</span>
          </div>
        ) : talk ? (
          // ce a înțeles și ce răspunde; atins, deschide conversația întreagă
          <button
            type="button"
            onClick={() => setOpen(true)}
            data-error={talk.error || undefined}
            aria-live="polite"
            className={`helios-hud ${corner} focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none`}
          >
            <span className="helios-hud-label">
              {talk.a ? ASSISTANT_NAME : `${liveStatus ?? 'Procesez'}…`}
            </span>
            {talk.q && !talk.a && <span className="helios-hud-q">„{talk.q}”</span>}
            {talk.a && <span className="helios-hud-text">{speakable(talk.a)}</span>}
            {talk.a && !talk.error && (
              <span className="helios-hud-more">
                Deschide conversația <ArrowRight className="size-3.5" aria-hidden />
              </span>
            )}
          </button>
        ) : nudge ? (
          // Helios se oferă: apăsat, deschide chatul și trimite întrebarea potrivită
          <button
            key={nudge.id}
            type="button"
            onClick={takeNudge}
            className={`zirka-hint max-w-[16rem] rounded-[18px] ${corner} px-3.5 py-2 text-left text-sm font-semibold leading-snug shadow-lg focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none ${
              nudge.urgent ? 'bg-warning text-canvas' : `bg-ink text-canvas ${hintFresh ? '' : 'max-sm:hidden'}`
            }`}
          >
            {nudge.text}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={`zirka-hint rounded-full ${corner} bg-ink px-3.5 py-2 font-display text-sm font-bold tracking-tight text-canvas shadow-lg focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none ${hintFresh ? '' : 'max-sm:hidden'}`}
          >
            {online ? 'Cu ce vă pot ajuta?' : 'Fără semnal? Vă ajut eu'}
          </button>
        )}
        <button
          ref={bubbleRef}
          type="button"
          {...press}
          aria-label={`Deschide-l pe ${ASSISTANT_NAME}, asistentul ${BRAND.name}. Ține apăsat ca să vorbești, trage ca să-l muți.`}
          title="Apasă ca să scrii (Alt+H), ține apăsat ca să vorbești, trage ca să-l muți"
          data-dragging={dragging || undefined}
          className="zirka-launcher relative grid size-16 touch-none place-items-center rounded-full bg-canvas shadow-[0_10px_30px_-6px_rgba(255,179,71,0.5)] select-none focus-visible:ring-4 focus-visible:ring-focus focus-visible:outline-none"
        >
          <ZirkaOrb state={orbState} level={voice.level} size={58} />
        </button>
      </div>
    )
  }

  const onlyGreeting = turns.length === 1

  return (
    <>
      {/* pe telefon panoul e o foaie de jos, cu fundal întunecat în spate */}
      <div aria-hidden data-closing={closing} onClick={() => performance.now() - openedAt.current > 400 && close()} className="zirka-backdrop fixed inset-0 z-50 bg-black/60 sm:hidden lg:block lg:bg-black/35" />
      <section
        role="dialog"
        onPointerDownCapture={() => audioContext()} // prima atingere pornește sunetul, ca vocea să aibă timbrul lui Helios
        aria-label={`${ASSISTANT_NAME}, asistentul ${BRAND.name}`}
        data-closing={closing}
        onKeyDown={(e) => e.key === 'Escape' && close()}
        style={kb ? { bottom: kb.bottom, height: kb.height } : undefined}
        className="zirka-panel fixed inset-x-0 bottom-0 z-50 flex h-[94dvh] flex-col overflow-hidden rounded-t-[28px] bg-surface text-ink shadow-[0_-20px_60px_-20px_rgba(0,0,0,0.8)] sm:inset-x-auto sm:right-4 sm:bottom-[calc(var(--bottom-nav-h,0px)+1rem)] sm:h-[min(760px,calc(100dvh-var(--bottom-nav-h,0px)-2rem))] sm:w-[480px] lg:top-4 lg:bottom-4 lg:h-auto lg:w-[min(780px,calc(100vw-2rem))] xl:w-[min(860px,48vw)] sm:rounded-[28px] sm:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.05)]"
      >
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-line-strong sm:hidden" aria-hidden />
        <header className="flex shrink-0 items-center justify-between gap-2 px-4 pt-3 pb-3 sm:pt-4">
          <div className="flex min-w-0 items-center gap-3">
            <ZirkaOrb state={orbState} level={voice.level} size={46} />
            <div className="min-w-0">
              <h2 className="font-display text-xl leading-none font-bold tracking-tight">{ASSISTANT_NAME}</h2>
              <p className="mt-1 flex items-center gap-1.5 text-xs whitespace-nowrap text-muted" aria-live="polite">
                <span
                  className={`size-1.5 rounded-full ${orbState === 'idle' ? 'bg-primary' : orbState === 'thinking' ? 'bg-pop-pink' : 'bg-wave'}`}
                  aria-hidden
                />
                {orbState === 'idle' && !online ? 'Fără semnal' : STATUS[orbState]}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {voice.canSpeak && <VoicePicker onSample={voice.speak} />}
            {!onlyGreeting && (
              <button
                type="button"
                onClick={reset}
                aria-label="Conversație nouă"
                title="Conversație nouă"
                className="grid size-10 place-items-center rounded-full text-muted hover:bg-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
              >
                <RotateCcw className="size-4" aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={close}
              aria-label={`Închide-l pe ${ASSISTANT_NAME}`}
              className="grid size-10 place-items-center rounded-full bg-subtle text-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
        </header>

        <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pt-2 pb-4" aria-live="polite" aria-busy={busy}>
          {!online && (
            <div className="zirka-msg flex items-start gap-3 rounded-[20px] bg-warning-soft px-4 py-3 text-[15px] text-ink" role="status">
              <WifiOff className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
              <p>
                <strong>Fără semnal.</strong> Îți răspund din ce am salvat pe telefon: urgențe, apă, toalete, prieteni, program, bilete și
                autobuze.
              </p>
            </div>
          )}

          {onlyGreeting && (
            <div className="zirka-msg flex items-center gap-4 px-1 pt-2 lg:gap-6 lg:pt-6">
              <span className="shrink-0">
                <ZirkaOrb state={orbState} level={voice.level} size={76} />
              </span>
              <div className="min-w-0">
                <p className="font-display text-[28px] leading-none font-bold tracking-tight lg:text-[44px]">
                  {user?.first_name ? `${hello()}, ${user.first_name}.` : `${hello()}.`} Sunt <span className="text-wave">{ASSISTANT_NAME}</span>
                </p>
                <p className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-muted lg:text-base">
                  Vă fac un plan cu buget, vă găsesc prietenii, vă duc unde aveți nevoie în aplicație și vă ajut și fără semnal. Țineți apăsat pe soare ca să-mi vorbiți, de pe orice pagină.
                </p>
              </div>
            </div>
          )}

          {onlyGreeting && !busy && nudge && (
            <button
              type="button"
              onClick={takeNudge}
              className={`zirka-msg zirka-chip flex w-full items-center gap-3 rounded-[22px] px-4 py-3.5 text-left focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none ${
                nudge.urgent ? 'bg-warning text-canvas' : 'bg-wave/15 text-ink hover:bg-wave/25'
              }`}
            >
              <Sparkles className="size-5 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className={`block text-xs font-bold ${nudge.urgent ? 'text-canvas/80' : 'text-wave'}`}>{nudge.urgent ? 'Important acum' : 'Pentru tine acum'}</span>
                <span className="block text-[15px] font-semibold leading-snug">{nudge.text}</span>
              </span>
              <ArrowRight className="size-5 shrink-0" aria-hidden />
            </button>
          )}

          {!onlyGreeting &&
            turns.map((t, ti) => (
              <div key={ti} data-turn={t.role} className={`zirka-msg flex gap-2 ${t.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {t.role === 'assistant' && (
                  <span className="mt-0.5 shrink-0" aria-hidden>
                    <HeliosMark error={t.error} />
                  </span>
                )}
                <div className={`min-w-0 space-y-2 ${t.role === 'user' ? 'max-w-[82%] lg:max-w-[70%]' : 'max-w-[88%] lg:max-w-[80%]'}`}>
                  {t.role === 'assistant' && <span className="sr-only">{ASSISTANT_NAME}:</span>}
                  <div
                    className={
                      t.role === 'user'
                        ? 'rounded-[22px] rounded-br-md bg-primary px-4 py-2.5 text-base font-medium whitespace-pre-wrap text-on-primary'
                        : t.error
                          ? 'rounded-[22px] rounded-tl-md bg-warning-soft px-4 py-2.5 text-sm text-warning'
                          : 'rounded-[22px] rounded-tl-md bg-subtle px-4 py-3 text-base leading-relaxed text-ink'
                    }
                  >
                    {t.role === 'assistant' && !t.error ? (
                      reveal?.idx === ti ? (
                        // în timp ce apare, cititorul de ecran primește tot textul o singură dată, nu literă cu literă
                        <div onClick={() => setReveal(null)}>
                          <div className="sr-only">{t.content}</div>
                          <div aria-hidden>
                            <RichText text={t.content.slice(0, reveal.n)} />
                          </div>
                        </div>
                      ) : (
                        <RichText text={t.content} />
                      )
                    ) : (
                      t.content
                    )}
                  </div>
                  {t.actions && t.actions.length > 0 && reveal?.idx !== ti && (
                    <ActionList
                      actions={t.actions}
                      turnIdx={ti}
                      done={done}
                      onRun={runAction}
                      onAddAll={() => void addAll(ti, t.actions!)}
                    />
                  )}
                </div>
              </div>
            ))}

          {busy && liveText && (
            <div className="zirka-msg flex items-start gap-2">
              <HeliosMark />
              <div className="max-w-[85%] rounded-[22px] rounded-tl-md bg-subtle px-4 py-3 text-[15px] text-ink">
                <RichText text={liveText} />
              </div>
            </div>
          )}
          {busy && !liveText && (
            <div className="zirka-msg flex items-center gap-2" role="status">
              <HeliosMark />
              <span className="flex items-center gap-2.5 rounded-[22px] rounded-tl-md bg-subtle px-4 py-3">
                <span className="zirka-dots flex items-center gap-1" aria-hidden>
                  <span className="bg-wave" />
                  <span className="bg-pop-pink" />
                  <span className="bg-primary" />
                </span>
                <span className="text-sm text-muted">{liveStatus ? `${liveStatus}…` : `${ASSISTANT_NAME} se gândește`}</span>
              </span>
            </div>
          )}

          {onlyGreeting && !busy && !disabledReason && (
            <div className={`flex flex-col gap-6 pt-1 ${online ? '' : 'flex-col-reverse'}`}>
              <section aria-label="Vă pot ajuta cu">
                <h3 className="mb-2.5 px-1 text-sm font-bold text-muted">Vă pot ajuta cu</h3>
                <div className="grid gap-2 lg:grid-cols-2">
                  {suggestionsFor(pathname, user).map((s, i) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void send(s)}
                      className="zirka-chip flex min-h-12 items-center gap-3 rounded-[18px] bg-subtle px-3.5 py-2.5 text-left text-[15px] text-ink hover:bg-line-strong/60 focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
                    >
                      <span className={`size-2.5 shrink-0 rounded-full ${CHIP_DOTS[i % CHIP_DOTS.length]}`} aria-hidden />
                      <span className="min-w-0 flex-1">{s}</span>
                      <ArrowRight className="size-4 shrink-0 text-faint" aria-hidden />
                    </button>
                  ))}
                </div>
              </section>
              <OfflineTiles onPick={(p) => void send(p)} />
            </div>
          )}

          {!onlyGreeting && !busy && !disabledReason && turns[turns.length - 1]?.role === 'assistant' && reveal === null && (
            <FollowUps
              className="pl-9"
              items={nextPrompts(turns.filter((t) => t.role === 'user').map((t) => t.content), suggestionsFor(pathname, user), online)}
              onPick={(p) => void send(p)}
            />
          )}
        </div>

        {disabledReason ? (
          <p className="bg-subtle px-5 py-4 text-xs text-muted">{disabledReason}</p>
        ) : (
          <form onSubmit={onSubmit} className="shrink-0 px-3 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div
              className={`flex items-end gap-1.5 rounded-[24px] bg-subtle p-1.5 ring-2 transition-shadow focus-within:ring-wave/60 ${voice.state === 'listening' ? 'ring-wave' : 'ring-transparent'}`}
            >
              <label htmlFor="assistant-input" className="sr-only">
                Mesaj pentru {ASSISTANT_NAME}
              </label>
              <textarea
                id="assistant-input"
                ref={inputRef}
                rows={1}
                value={input}
                maxLength={4000}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={voice.state === 'listening' ? voice.transcript || 'Te ascult…' : online ? `Întreabă-l pe ${ASSISTANT_NAME}…` : 'Merge și fără semnal…'}
                className="min-h-11 flex-1 resize-none overflow-hidden bg-transparent px-3 py-2.5 text-base leading-6 text-ink placeholder:text-faint focus:outline-none"
              />
              {voice.canListen && (
                <button
                  type="button"
                  onClick={() => (voice.state === 'listening' || voice.state === 'speaking' ? voice.stop() : voice.listen())}
                  disabled={busy}
                  aria-pressed={voice.state === 'listening'}
                  aria-label={voice.state === 'listening' ? 'Oprește microfonul' : `Vorbește cu ${ASSISTANT_NAME}`}
                  className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none disabled:opacity-40 ${
                    voice.state === 'listening' ? 'bg-wave text-canvas' : 'text-muted hover:bg-line-strong/60 hover:text-ink'
                  }`}
                >
                  {voice.state === 'listening' ? <LevelBars level={voice.level} /> : <Mic className="size-5" aria-hidden />}
                </button>
              )}
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Trimite"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition-transform hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none active:scale-90 disabled:bg-line-strong disabled:text-faint"
              >
                <ArrowUp className="size-5" aria-hidden />
              </button>
            </div>
          </form>
        )}
        {voice.error && (
          <p role="status" className="px-5 pb-3 text-xs text-danger">
            {voice.error}
          </p>
        )}
      </section>
    </>
  )
}

const STATUS: Record<ZirkaOrbState, string> = {
  idle: 'La dispoziția dumneavoastră',
  listening: 'Vă ascult…',
  thinking: 'Procesez…',
  speaking: 'Vă răspund',
}

const CHIP_DOTS = ['bg-pop-lime', 'bg-pop-cyan', 'bg-pop-coral', 'bg-pop-pink']

/** Barele de pe microfon, cât timp ascultă: urmăresc volumul vocii. */
function LevelBars({ level }: { level: number }) {
  const l = Math.min(1, Math.max(0, level))
  return (
    <span className="zirka-bars flex h-5 items-center gap-[3px]" aria-hidden>
      {[0.5, 0.85, 1, 0.75, 0.45].map((k, i) => (
        <span key={i} style={{ height: `${Math.max(4, 4 + l * k * 16)}px` }} />
      ))}
    </span>
  )
}

const ICONS: Record<ZirkaAction['type'], typeof MapPin> = {
  add_to_cart: ShoppingCart,
  open_event: Ticket,
  show_place: MapPin,
  navigate: ArrowRight,
  locate: UserRound,
  discount: Percent,
}
const ACTION_TINT: Partial<Record<ZirkaAction['type'], string>> = {
  add_to_cart: 'bg-primary/15 text-primary',
  open_event: 'bg-pop-coral/15 text-pop-coral',
  show_place: 'bg-wave/15 text-wave',
  locate: 'bg-pop-pink/15 text-pop-pink',
  discount: 'bg-pop-sun/15 text-pop-sun',
}
const VERBS: Record<ZirkaAction['type'], string> = {
  add_to_cart: 'Adaugă în coș',
  open_event: 'Vezi evenimentul',
  show_place: 'Arată pe hartă',
  navigate: 'Mergi la',
  locate: 'Arată',
  discount: 'Vezi',
}

function ActionList({
  actions,
  turnIdx,
  done,
  onRun,
  onAddAll,
}: {
  actions: ZirkaAction[]
  turnIdx: number
  done: Record<string, string>
  onRun: (turnIdx: number, i: number, a: ZirkaAction) => void
  onAddAll: () => void
}) {
  const cartActions = actions.filter((a) => a.type === 'add_to_cart')
  const allAdded = actions.every((a, i) => a.type !== 'add_to_cart' || done[`${turnIdx}-${i}`] === 'ok')

  return (
    <div className="space-y-2">
      {actions.map((a, i) => {
        const state = done[`${turnIdx}-${i}`]
        const Icon = ICONS[a.type] ?? ArrowRight
        const verb = VERBS[a.type] ?? 'Deschide'
        const failed = state && state !== 'ok' && state !== 'loading'
        if (a.type === 'open_event') return <EventActionCard key={i} slug={a.slug} label={a.label} onOpen={() => onRun(turnIdx, i, a)} />
        return (
          <div key={i}>
            <button
              type="button"
              disabled={state === 'ok' || state === 'loading'}
              onClick={() => onRun(turnIdx, i, a)}
              className="zirka-chip group flex w-full items-center gap-3 rounded-[18px] bg-canvas py-2 pr-3 pl-2 text-left text-sm ring-1 ring-white/5 hover:ring-wave/60 focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none disabled:cursor-default disabled:opacity-70 disabled:hover:ring-white/5"
            >
              <span
                className={`grid size-8 shrink-0 place-items-center rounded-full ${state === 'ok' ? 'bg-primary text-on-primary' : ACTION_TINT[a.type] ?? 'bg-wave/15 text-wave'}`}
              >
                {state === 'ok' ? (
                  <Check className="size-4" aria-hidden />
                ) : state === 'loading' ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Icon className="size-4" aria-hidden />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-faint">{state === 'ok' ? 'Adăugat' : verb}</span>
                <span className="block font-medium text-ink">{a.label}</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-disabled:hidden" aria-hidden />
            </button>
            {failed && <p className="px-1 pt-1 text-xs text-danger">{state}</p>}
          </div>
        )
      })}
      {cartActions.length > 1 && !allAdded && (
        <button
          type="button"
          onClick={onAddAll}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-on-primary hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none active:scale-[0.98]"
        >
          <ShoppingCart className="size-4" aria-hidden />
          Adaugă tot planul în coș
        </button>
      )}
    </div>
  )
}

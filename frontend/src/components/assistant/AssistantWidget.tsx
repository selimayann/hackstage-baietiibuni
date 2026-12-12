// Owner: Petru. Task: docs/team/petru.md
// Bula de chat montată în Layout, pe toate paginile.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Bot, Check, Loader2, MapPin, Mic, MicOff, Percent, Send, ShoppingCart, Sparkles, Ticket, UserRound, X } from 'lucide-react'
import { ApiError, chat } from '../../api/client'
import type { AssistantAction, ChatMessage, User } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { useCart } from '../../state/CartContext'
import { BRAND } from '../../brand'
import RichText from './RichText'
import { ASSISTANT_NAME, actionTarget, type ZirkaAction } from './zirka'
import { useZirkaVoice } from './useZirkaVoice'

const SPEECH_LANG: Record<string, string> = { ro: 'ro-RO', en: 'en-US', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', es: 'es-ES', hu: 'hu-HU' }

interface Turn extends ChatMessage {
  actions?: ZirkaAction[]
  error?: boolean
}

const STORAGE_KEY = 'assistant_history'
const GREETING: Turn = {
  role: 'assistant',
  content: `Salut! Sunt ${ASSISTANT_NAME}, asistentul ${BRAND.name}. Îți fac un plan cu buget, îți găsesc prietenii, te duc unde ai nevoie în aplicație și răspund la întrebări din regulament.`,
}
// Câte mesaje trimitem serverului: el primește cel mult 50, fiecare de cel mult 4000 de caractere
const MAX_TURNS = 20
const MAX_CHARS = 4000

/** Sugestiile de la început, după pagina pe care e omul și după cine e. Cel mult 4. */
function suggestionsFor(pathname: string, user: User | null): string[] {
  const s: string[] = []
  const page = pathname.split('/')[1] ?? ''
  if (page === 'eveniment' || page === 'artist') s.push('Ce bilete mai sunt și cât costă cu tot cu comisioane?', 'Cum ajung acolo cu autobuzul?')
  else if (page === 'harta' || page === 'locatie') s.push('Unde e cel mai apropiat punct medical?', 'Unde găsesc apă gratuită?')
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

  useEffect(() => {
    if (!reveal) return
    const len = turns[reveal.idx]?.content.length ?? 0
    if (reveal.n >= len) {
      setReveal(null)
      return
    }
    const id = window.setTimeout(() => setReveal({ idx: reveal.idx, n: reveal.n + Math.max(3, Math.ceil(len / 120)) }), 16)
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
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

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [turns, busy, open])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  // Alte pagini (de ex. Acasă) deschid asistentul cu un mesaj pregătit:
  // window.dispatchEvent(new CustomEvent('assistant:open', { detail: { prompt } }))
  const sendRef = useRef<(text: string, spoken?: boolean) => Promise<void>>(async () => {})
  const voice = useZirkaVoice({
    lang: SPEECH_LANG[user?.language ?? 'ro'] ?? 'ro-RO',
    onFinal: (text) => void sendRef.current(text, true),
  })
  useEffect(() => {
    const onOpen = (e: Event) => {
      const prompt = (e as CustomEvent<{ prompt?: string } | undefined>).detail?.prompt
      setOpen(true)
      if (prompt) void sendRef.current(prompt)
    }
    window.addEventListener('assistant:open', onOpen)
    return () => window.removeEventListener('assistant:open', onOpen)
  }, [])

  const close = () => {
    voice.stop() // închis: nu mai ascultă și nu mai vorbește pe ascuns
    setOpen(false)
    bubbleRef.current?.focus()
  }

  async function send(text: string, spoken = false) {
    const content = text.trim()
    if (!content || disabledReason) return
    if (busy) {
      setInput(content) // Zirka încă răspunde: întrebarea venită de pe altă pagină așteaptă în câmp, nu se pierde
      return
    }
    const next: Turn[] = [...turns.filter((t) => !t.error), { role: 'user', content }]
    setTurns(next)
    setInput('')
    setBusy(true)
    try {
      // ultimele mesaje, începând cu unul de la om (salutul și răspunsurile foarte lungi nu blochează conversația)
      let recent = next.slice(-MAX_TURNS)
      while (recent.length > 1 && recent[0].role !== 'user') recent = recent.slice(1)
      const res = await chat(
        recent.map(({ role, content }) => ({ role, content: content.slice(0, MAX_CHARS) })),
        cart?.id,
      )
      if (res.cart) replaceCart(res.cart)
      setTurns([...next, { role: 'assistant', content: res.reply, actions: res.actions }])
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) setReveal({ idx: next.length, n: 0 })
      if (spoken) voice.speak(res.reply) // întrebat cu vocea: răspunde cu vocea
    } catch (e) {
      const msg =
        e instanceof ApiError && e.status === 422
          ? 'Mesajul e prea lung. Scrie-l mai scurt sau începe o conversație nouă.'
          : e instanceof Error && e.message && !e.message.includes('[object')
            ? e.message
            : 'Ceva n-a mers. Încearcă din nou.'
      if (e instanceof ApiError && e.status === 503 && msg.includes('dezactivat')) setDisabledReason(msg)
      setTurns([...next, { role: 'assistant', content: msg, error: true }])
    } finally {
      setBusy(false)
      inputRef.current?.focus()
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

  if (!open) {
    // pe telefon, în coș și la checkout butonul rotund ar acoperi butoanele din dreapta jos (#139)
    const formPage = /^\/(cos|checkout)(\/|$)/.test(pathname)
    return (
      <button
        ref={bubbleRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Deschide-l pe ${ASSISTANT_NAME}, asistentul ${BRAND.name}`}
        className={`${formPage ? 'max-lg:hidden ' : ''}fixed right-4 bottom-[calc(var(--bottom-nav-h,0px)+1rem)] z-50 flex items-center gap-2 rounded-full bg-primary px-4 py-3 font-semibold text-on-primary shadow-card hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-focus focus-visible:outline-none`}
      >
        <Sparkles className="size-5" aria-hidden />
        <span className="hidden sm:inline">{ASSISTANT_NAME}</span>
      </button>
    )
  }

  const onlyGreeting = turns.length === 1

  return (
    <section
      role="dialog"
      aria-label={`${ASSISTANT_NAME}, asistentul ${BRAND.name}`}
      onKeyDown={(e) => e.key === 'Escape' && close()}
      className="fixed inset-x-2 bottom-[calc(var(--bottom-nav-h,0px)+0.5rem)] z-50 flex max-h-[calc(85vh-var(--bottom-nav-h,0px))] flex-col overflow-hidden rounded-3xl bg-raised text-ink shadow-card ring-1 ring-line-strong sm:inset-x-auto sm:right-4 sm:bottom-[calc(var(--bottom-nav-h,0px)+1rem)] sm:h-[640px] sm:w-[400px]"
    >
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Bot className="size-5 text-primary" aria-hidden />
          <div>
            <h2 className="text-sm font-semibold">{ASSISTANT_NAME}</h2>
            <p className="text-xs text-muted">Planuri, bilete, regulament, hartă</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {!onlyGreeting && (
            <button type="button" onClick={reset} className="rounded px-2 py-1 text-xs hover:bg-subtle">
              Conversație nouă
            </button>
          )}
          <button type="button" onClick={close} aria-label={`Închide-l pe ${ASSISTANT_NAME}`} className="rounded p-1 hover:bg-subtle">
            <X className="size-5" aria-hidden />
          </button>
        </div>
      </header>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-4" aria-live="polite" aria-busy={busy}>
        {turns.map((t, ti) => (
          <div key={ti} className={t.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div className="max-w-[88%] space-y-2">
              <div
                className={
                  t.role === 'user'
                    ? 'rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm whitespace-pre-wrap text-on-primary'
                    : t.error
                      ? 'rounded-2xl rounded-bl-sm border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-warning'
                      : 'rounded-2xl rounded-bl-sm bg-subtle px-3 py-2 text-sm'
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

        {busy && (
          <div className="flex items-center gap-2 text-sm text-muted" role="status">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {ASSISTANT_NAME} scrie…
          </div>
        )}

        {onlyGreeting && !busy && !disabledReason && (
          <div className="space-y-2 pt-1">
            <p className="text-xs font-medium text-muted">Încearcă:</p>
            {suggestionsFor(pathname, user).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void send(s)}
                className="block w-full rounded-xl border border-line-strong px-3 py-2 text-left text-sm text-ink hover:bg-subtle focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {disabledReason ? (
        <p className="border-t border-line bg-surface px-4 py-3 text-xs text-muted">{disabledReason}</p>
      ) : (
        <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-line p-3">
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
            placeholder={voice.state === 'listening' ? voice.transcript || 'Te ascult…' : 'Scrie sau vorbește…'}
            className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-focus focus:outline-none"
          />
          {voice.canListen && (
            <button
              type="button"
              onClick={() => (voice.state === 'listening' || voice.state === 'speaking' ? voice.stop() : voice.listen())}
              disabled={busy}
              aria-pressed={voice.state === 'listening'}
              aria-label={voice.state === 'listening' ? 'Oprește microfonul' : `Vorbește cu ${ASSISTANT_NAME}`}
              className={
                voice.state === 'listening'
                  ? 'animate-pulse rounded-xl bg-danger p-2.5 text-white disabled:opacity-40'
                  : 'rounded-xl border border-line-strong p-2.5 text-ink hover:bg-subtle disabled:opacity-40'
              }
            >
              {voice.state === 'listening' ? <MicOff className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
            </button>
          )}
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Trimite"
            className="rounded-xl bg-primary p-2.5 text-on-primary hover:bg-primary-hover disabled:opacity-40"
          >
            <Send className="size-4" aria-hidden />
          </button>
        </form>
      )}
      {voice.error && (
        <p role="status" className="px-4 pb-3 text-xs text-danger">
          {voice.error}
        </p>
      )}
    </section>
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
    <div className="space-y-1.5">
      {actions.map((a, i) => {
        const state = done[`${turnIdx}-${i}`]
        const Icon = ICONS[a.type] ?? ArrowRight
        const verb = VERBS[a.type] ?? 'Deschide'
        const failed = state && state !== 'ok' && state !== 'loading'
        return (
          <div key={i}>
            <button
              type="button"
              disabled={state === 'ok' || state === 'loading'}
              onClick={() => onRun(turnIdx, i, a)}
              className="flex w-full items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 py-2 text-left text-sm hover:border-primary hover:bg-subtle disabled:cursor-default disabled:opacity-70"
            >
              {state === 'ok' ? (
                <Check className="size-4 shrink-0 text-success" aria-hidden />
              ) : state === 'loading' ? (
                <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
              ) : (
                <Icon className="size-4 shrink-0 text-primary" aria-hidden />
              )}
              <span className="flex-1">
                <span className="font-medium">{state === 'ok' ? 'Adăugat' : verb}:</span> {a.label}
              </span>
            </button>
            {failed && <p className="px-1 pt-1 text-xs text-danger">{state}</p>}
          </div>
        )
      })}
      {cartActions.length > 1 && !allAdded && (
        <button
          type="button"
          onClick={onAddAll}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover"
        >
          <ShoppingCart className="size-4" aria-hidden />
          Adaugă tot planul în coș
        </button>
      )}
    </div>
  )
}

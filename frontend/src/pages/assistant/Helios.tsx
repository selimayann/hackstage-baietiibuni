// Owner: Robert. Task: docs/team/robert.md, „WAVEZ 2” (3, 4). /zirka: ecranul asistentului cu voce.
// Sfera arată starea (ascultă, gândește, vorbește), tot ce se spune apare și scris, iar butonul mare pornește microfonul.
// Răspunsurile vin din asistentul lui Petru (chat), iar vocea din hook-ul lui (useZirkaVoice, cu „Hei, Helios”).
// Acțiunile din răspuns: navigate (o pagină), locate (omul pe /prieteni), discount (cardul de reducere).
// 13 dec (Denis): aceleași propuneri ca fereastra de chat: „Merge și fără semnal”, „Te mai pot ajuta cu” după
// fiecare răspuns, bannerul fără semnal și câmpul de scris care crește cu textul.
import { ArrowRight, ArrowUp, Keyboard, Mic, Square, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useZirkaVoice } from '../../components/assistant/useZirkaVoice'
import { useCart } from '../../state/CartContext'
import { useAuth } from '../../state/AuthContext'
import { chatStream, getLive } from '../../api/client'
import { isOffline, nextPrompts, offlineAnswer, warmOffline } from '../../components/assistant/offline'
import { usePressToTalk } from '../../components/assistant/pressToTalk'
import { spokenStream } from '../../components/assistant/spokenStream'
import { earcon } from '../../components/assistant/earcon'
import { localCommand } from '../../components/assistant/voiceCommands'
import VoicePicker from '../../components/assistant/VoicePicker'
import type { AssistantAction, ChatMessage, LiveStatus } from '../../api/types'
import RichText from '../../components/assistant/RichText'
import ZirkaOrb, { type ZirkaOrbState } from '../../components/assistant/ZirkaOrb'
import DiscountCard from '../../components/hud/DiscountCard'
import EventActionCard from '../../components/assistant/EventActionCard'
import { crowdNudge } from '../../components/assistant/proactive'
import { FollowUps, OfflineTiles } from '../../components/assistant/Suggestions'

const SUGGESTIONS = ['Unde e Lena?', 'Cine cântă acum?', 'Unde găsesc apă?', 'Am vreo reducere la mâncare?']
const CHIP_DOTS = ['bg-pop-lime', 'bg-pop-cyan', 'bg-pop-coral', 'bg-pop-pink']
const LABEL: Record<ZirkaOrbState, string> = {
  idle: 'Sunt aici',
  listening: 'Te ascult…',
  thinking: 'Procesez…',
  speaking: 'Îți răspund',
}

export default function Helios() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [actions, setActions] = useState<AssistantAction[]>([])
  const [thinking, setThinking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const logRef = useRef<HTMLDivElement>(null)
  // #210: avertizarea cea mai importantă din /live (public), cu zona liberă cea mai apropiată
  const [live, setLive] = useState<LiveStatus | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => getLive().then((l) => alive && setLive(l)).catch(() => {})
    load()
    const t = window.setInterval(load, 20000)
    return () => { alive = false; window.clearInterval(t) }
  }, [])
  const tip = crowdNudge(live)
  const crowdTip = tip && { text: tip.text, to: tip.to }
  const [liveStatus, setLiveStatus] = useState<string | null>(null)
  const navigate = useNavigate()
  // biletele și prietenii se salvează pentru folosirea offline doar pentru un cont logat (#322: altfel 401 în consolă)
  const { user } = useAuth()
  useEffect(() => {
    if (navigator.onLine) void warmOffline(!!user)
  }, [user])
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
  const voiceRef = useRef<{ speak: (t: string, append?: boolean) => void; setThinking: (on: boolean) => void; stop: () => void } | null>(null)
  const { cart, applyCoupon } = useCart()

  const ask = useCallback(async (q: string) => {
    if (!q.trim()) return
    const next: ChatMessage[] = [...messages, { role: 'user', content: q.trim() }]
    setMessages(next)
    setThinking(true)
    voiceRef.current?.setThinking(true)
    setError(null)
    try {
      // ce caută acum („Caut pe hartă”), arătat sub soare; fără semnal răspunde din ce a salvat pe telefon
      const talk = voiceRef.current ? spokenStream(voiceRef.current) : null // citește răspunsul cât vine
      const r = !navigator.onLine ? await offlineAnswer(q) : await chatStream(next, {
        context: { path: '/zirka', voice: true }, // aici răspunsul se aude: Helios răspunde scurt, cum se vorbește
        onStatus: (st) => {
          setLiveStatus(st)
          talk?.onStatus()
        },
        onText: (t) => talk?.onText(t),
      }).catch((e) => {
        if (!isOffline(e)) throw e
        setOnline(false)
        return offlineAnswer(q)
      })
      setLiveStatus(null)
      setMessages([...next, { role: 'assistant', content: r.reply }])
      setActions(r.actions)
      setThinking(false)
      // întâi „nu mai gândește”, apoi vorbește: altfel starea „vorbește” e suprascrisă cu „idle” (#157)
      voiceRef.current?.setThinking(false)
      talk?.finish(r.reply)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Helios nu răspunde acum. Încearcă din nou.')
      setLiveStatus(null)
      setThinking(false)
      voiceRef.current?.setThinking(false)
    }
  }, [messages])

  // comenzile simple spuse cu vocea („du-mă la hartă”, „înapoi”, „taci”) se fac pe loc, fără server
  const heard = useCallback((said: string) => {
    const cmd = localCommand(said)
    if (!cmd) return void ask(said)
    if (cmd.stop) voiceRef.current?.stop()
    if (cmd.reply) {
      setMessages((m) => [...m, { role: 'user', content: said }, { role: 'assistant', content: cmd.reply }])
      setActions([])
      voiceRef.current?.speak(cmd.reply)
    }
    if (cmd.path) navigate(cmd.path)
    if (cmd.back) navigate(-1)
  }, [ask, navigate])

  const voice = useZirkaVoice({ onFinal: heard })
  useEffect(() => {
    voiceRef.current = voice
  }, [voice])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight })
  }, [messages, voice.interim])
  // întrebarea vine de pe o placă de jos: pagina urcă la conversație, ca omul să vadă răspunsul
  const asked = messages.filter((m) => m.role === 'user').length
  useEffect(() => {
    if (!asked) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    logRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
  }, [asked])

  const state: ZirkaOrbState = voice.listening ? 'listening' : thinking ? 'thinking' : voice.speaking ? 'speaking' : 'idle'
  const voiceError = voice.error
  // #157: cât vorbește Helios, o apăsare îl oprește și ascultă imediat (omul vrea să-i răspundă).
  // Pauza scurtă lasă browserul să închidă vocea înainte să pornească microfonul.
  const mic = () => {
    if (voice.listening) return voice.stop()
    if (voice.speaking) {
      voice.stop()
      window.setTimeout(() => { if (!voice.listen()) setTyping(true) }, 250)
      return
    }
    if (!voice.listen()) setTyping(true)
  }

  // #206: atingere = ca până acum; ținut apăsat = ascultă cât ții, la ridicare trimite
  const press = usePressToTalk({
    onTap: mic,
    onHold: () => {
      earcon('listen')
      if (!voice.listen(true)) setTyping(true)
    },
    onRelease: () => {
      earcon('got')
      voice.release()
    },
  })

  // dacă vocea nu anunță finalul (Chrome, la texte lungi), nu lăsăm sfera blocată pe „vorbește”; vocea de pe server pornește după 1–4 s
  const lastReply = [...messages].reverse().find((m) => m.role === 'assistant')?.content ?? ''
  useEffect(() => {
    if (!voice.speaking) return
    const t = window.setTimeout(() => voice.stop(), 12000 + lastReply.length * 90)
    return () => window.clearTimeout(t)
  }, [voice, voice.speaking, lastReply])
  const send = (e?: FormEvent) => {
    e?.preventDefault()
    if (!text.trim() || thinking) return
    void ask(text)
    setText('')
  }
  // câmpul de scris crește cu textul, până la ~6 rânduri
  const inputRef = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`
    el.style.overflowY = el.scrollHeight > 168 ? 'auto' : 'hidden'
  }, [text, typing])
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }
  const last = [...messages].reverse().find((m) => m.role === 'assistant')
  const active = voice.listening || voice.speaking
  const lvl = Math.min(1, Math.max(0, voice.level))

  return (
    <div className="relative min-h-full overflow-hidden bg-canvas text-ink">
      {/* lumina de sub sferă: marea de noapte */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-24 mx-auto h-[420px] max-w-2xl rounded-full opacity-60 blur-3xl"
        style={{
          background:
            state === 'thinking'
              ? 'radial-gradient(closest-side, rgba(255,111,174,0.28), transparent)'
              : 'radial-gradient(closest-side, rgba(90,216,242,0.22), transparent)',
        }}
      />
      <section className="relative mx-auto flex max-w-2xl flex-col items-center px-4 pt-8 pb-16 text-center sm:pt-12">
        <p className="text-sm font-semibold text-faint">Asistentul tău de festival</p>
        <h1 className="mt-1 font-display text-6xl leading-none font-bold tracking-tighter sm:text-7xl">
          Helios<span className="text-wave">.</span>
        </h1>

        <div className="mt-6">
          {/* Helios: soarele cu raze care sunt undele vocii (#195) */}
          <ZirkaOrb state={state} level={voice.level} size={260} className="mx-auto size-60 sm:size-[290px]" />
        </div>
        <p
          aria-live="polite"
          className="mt-3 flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm font-semibold text-muted"
        >
          <span
            aria-hidden
            className={`size-2 rounded-full ${state === 'idle' ? 'bg-primary' : state === 'thinking' ? 'bg-pop-pink' : 'bg-wave'}`}
          />
          {state === 'thinking' && liveStatus ? `${liveStatus}…` : LABEL[state]}
        </p>

        {!online && (
          <div role="status" className="zirka-msg mt-6 flex w-full items-start gap-3 rounded-[20px] bg-warning-soft px-4 py-3 text-left text-[15px] text-ink">
            <WifiOff className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
            <p>
              <strong>Fără semnal.</strong> Îți răspund din ce am salvat pe telefon: urgențe, apă, toalete, prieteni, program, bilete și autobuze.
            </p>
          </div>
        )}

        {/* #210: dacă e o avertizare de aglomerație sau de căldură, Helios o spune primul */}
        {crowdTip && (
          <div role="status" className="zirka-msg mt-8 flex w-full justify-start text-left">
            <div className="max-w-[88%] rounded-[22px] rounded-tl-md bg-warning-soft px-4 py-3 text-[15px] text-ink">
              <p>{crowdTip.text}</p>
              {crowdTip.to && (
                <Link to={crowdTip.to} className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-ink px-4 text-sm font-semibold text-canvas">
                  Vezi pe hartă <ArrowRight size={15} aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        )}

        {/* ce se spune apare și scris */}
        <div ref={logRef} aria-live="polite" className="mt-8 max-h-72 w-full space-y-3 overflow-y-auto overscroll-contain px-1 text-left [scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin]">
          {messages.length === 0 && !voice.interim && (
            <p className="mx-auto max-w-sm text-center text-[15px] leading-relaxed text-muted">
              Ține apăsat pe microfon și zi: unde ți-s prietenii, cine cântă, unde e apă.
            </p>
          )}
          {messages.slice(-4).map((m, i) => (
            <div key={`${messages.length}-${i}`} className={`zirka-msg flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[88%] px-4 py-2.5 text-base leading-relaxed ${
                  m.role === 'user'
                    ? 'rounded-[22px] rounded-br-md bg-primary font-medium text-on-primary'
                    : 'rounded-[22px] rounded-tl-md bg-surface text-ink'
                }`}
              >
                {m.role === 'assistant' ? <RichText text={m.content} /> : m.content}
              </div>
            </div>
          ))}
          {thinking && (
            <div className="zirka-msg flex" role="status">
              <span className="flex items-center gap-2.5 rounded-[22px] rounded-tl-md bg-surface px-4 py-3">
                <span className="zirka-dots flex items-center gap-1" aria-hidden>
                  <span className="bg-wave" />
                  <span className="bg-pop-pink" />
                  <span className="bg-primary" />
                </span>
                <span className="text-sm text-muted">Helios se gândește</span>
              </span>
            </div>
          )}
          {voice.interim && voice.listening && (
            <p className="text-right text-[15px] text-wave italic">{voice.interim}…</p>
          )}
        </div>
        {!thinking && last && messages[messages.length - 1]?.role === 'assistant' && (
          <FollowUps
            className="mt-4 w-full text-left"
            items={nextPrompts(messages.filter((m) => m.role === 'user').map((m) => m.content), SUGGESTIONS, online)}
            onPick={(p) => void ask(p)}
          />
        )}
        {(error || voiceError) && (
          <p role="alert" className="mt-3 rounded-2xl bg-danger-soft px-4 py-2.5 text-sm text-danger">
            {error ?? voiceError}
          </p>
        )}

        {actions.map((a) => a.type === 'discount' && (
          <DiscountCard key={a.code} offer={{ code: a.code, percent: a.percent, expires_at: a.expires_at, label: a.label }}
            onApply={cart && cart.items.length > 0 ? () => applyCoupon(a.code) : undefined} />
        ))}
        {/* evenimentele din răspuns, ca o cartelă cu poza, data și prețul */}
        {actions.some((a) => a.type === 'open_event') && (
          <div className="mt-4 grid w-full max-w-md gap-2 text-left">
            {actions.map((a, i) => a.type === 'open_event' && (
              <EventActionCard key={i} slug={a.slug} label={a.label} onOpen={() => navigate(`/eveniment/${a.slug}`)} />
            ))}
          </div>
        )}
        {actions.some((a) => a.type !== 'discount' && a.type !== 'add_to_cart' && a.type !== 'open_event') && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {actions.map((a, i) => {
              if (a.type === 'open_event') return null
              const to = a.type === 'navigate' ? a.path : a.type === 'locate' ? `/prieteni?om=${a.user_id}` : a.type === 'show_place' ? `/harta?loc=${a.slug}` : null
              return to && (
                <Link key={i} to={to} className="zirka-chip flex min-h-11 items-center gap-2 rounded-full bg-wave/15 px-4 text-sm font-bold text-wave hover:bg-wave/25 focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none">
                  {a.label}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )
            })}
          </div>
        )}

        <div className="mt-10 flex items-center gap-5">
          <button type="button" onClick={() => setTyping((t) => !t)} aria-pressed={typing}
            className={`grid size-14 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none ${typing ? 'bg-ink text-canvas' : 'bg-surface text-muted hover:text-ink'}`}>
            <Keyboard size={22} aria-hidden="true" /><span className="sr-only">Scrie în loc să vorbești</span>
          </button>
          <button type="button" {...press} disabled={thinking} title="Atinge sau ține apăsat ca să vorbești"
            style={active ? { boxShadow: `0 0 0 ${6 + lvl * 22}px rgba(90,216,242,${0.12 + lvl * 0.18})` } : undefined}
            className={`zirka-launcher grid size-24 place-items-center rounded-full transition-[background-color,box-shadow] duration-100 focus-visible:ring-4 focus-visible:ring-focus focus-visible:outline-none disabled:opacity-60 ${active ? 'bg-wave text-canvas' : 'bg-primary text-on-primary hover:bg-primary-hover'}`}>
            {active ? <Square size={30} fill="currentColor" aria-hidden="true" /> : <Mic size={36} aria-hidden="true" />}
            <span className="sr-only">{voice.listening ? 'Oprește ascultarea' : voice.speaking ? 'Oprește vocea' : 'Vorbește cu Helios'}</span>
          </button>
          <span className="size-14" aria-hidden="true" />
        </div>
        {voice.canListen && !active && !thinking && <p className="mt-3 text-sm text-faint">Atinge sau ține apăsat ca să vorbești</p>}
        {!voice.canListen && <p className="mt-4 text-sm text-faint">Browserul tău nu ascultă vocea: scrie întrebarea mai jos.</p>}
        {voice.canSpeak && <div className="mt-4"><VoicePicker wide onSample={voice.speak} /></div>}

        {(typing || !voice.canListen) && (
          <form onSubmit={send} className="zirka-msg mt-5 flex w-full max-w-lg items-end gap-1.5 rounded-[24px] bg-surface p-1.5 ring-2 ring-transparent focus-within:ring-wave/60">
            <label htmlFor="zirka-text" className="sr-only">Întreabă-l pe Helios</label>
            <textarea id="zirka-text" ref={inputRef} rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} maxLength={500}
              placeholder={online ? 'Întreabă-l pe Helios…' : 'Întreabă-mă, merge și offline'}
              className="min-h-11 flex-1 resize-none overflow-hidden bg-transparent px-4 py-2.5 text-base leading-6 placeholder:text-faint focus:outline-none" />
            <button type="submit" disabled={!text.trim() || thinking} className="grid size-11 place-items-center rounded-full bg-primary text-on-primary active:scale-90 disabled:bg-line-strong disabled:text-faint">
              <ArrowUp size={20} aria-hidden="true" /><span className="sr-only">Trimite</span>
            </button>
          </form>
        )}
        {messages.length === 0 && (
          <div className={`mt-6 flex flex-wrap justify-center gap-2 ${online ? '' : 'order-last'}`}>
            {SUGGESTIONS.map((s, i) => (
              <button key={s} type="button" onClick={() => void ask(s)}
                className="zirka-chip flex items-center gap-2 rounded-full bg-surface py-2.5 pr-4 pl-3 text-sm font-medium hover:bg-subtle focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none">
                <span className={`size-2.5 rounded-full ${CHIP_DOTS[i % CHIP_DOTS.length]}`} aria-hidden="true" />
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.length === 0 && (
          <div className="mt-8 w-full text-left">
            <OfflineTiles onPick={(p) => void ask(p)} />
          </div>
        )}
        {last && !voice.canSpeak && <p className="mt-4 text-sm text-faint">Browserul tău nu are voce: răspunsul e doar scris.</p>}
      </section>
    </div>
  )
}

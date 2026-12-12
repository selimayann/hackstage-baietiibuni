// Owner: Robert. Task: docs/team/robert.md, „WAVEZ 2” (3, 4). /zirka: ecranul asistentului cu voce.
// Sfera arată starea (ascultă, gândește, vorbește), tot ce se spune apare și scris, iar butonul mare pornește microfonul.
// Răspunsurile vin din asistentul lui Petru (chat), iar vocea din hook-ul lui (useZirkaVoice, cu „Hei, Zirka”).
// Acțiunile din răspuns: navigate (o pagină), locate (omul pe /prieteni), discount (cardul de reducere).
import { Keyboard, Mic, Send, Square } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useZirkaVoice } from '../../components/assistant/useZirkaVoice'
import { useCart } from '../../state/CartContext'
import { chat } from '../../api/client'
import type { AssistantAction, ChatMessage } from '../../api/types'
import RichText from '../../components/assistant/RichText'
import DiscountCard from '../../components/hud/DiscountCard'
import HudOrb from '../../components/hud/HudOrb'
import { ORB_LABEL, type OrbState } from '../../components/hud/orb'
import '../../components/hud/hud.css'
import '../../components/discovery/type.css'

const SUGGESTIONS = ['Unde e Lena?', 'Cine cântă acum?', 'Unde găsesc apă?', 'Am vreo reducere la mâncare?']

export default function Zirka() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [actions, setActions] = useState<AssistantAction[]>([])
  const [thinking, setThinking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const logRef = useRef<HTMLDivElement>(null)
  const voiceRef = useRef<{ speak: (t: string) => void; setThinking: (on: boolean) => void } | null>(null)
  const { cart, applyCoupon } = useCart()

  const ask = useCallback(async (q: string) => {
    if (!q.trim()) return
    const next: ChatMessage[] = [...messages, { role: 'user', content: q.trim() }]
    setMessages(next)
    setThinking(true)
    voiceRef.current?.setThinking(true)
    setError(null)
    try {
      const r = await chat(next)
      setMessages([...next, { role: 'assistant', content: r.reply }])
      setActions(r.actions)
      setThinking(false)
      // întâi „nu mai gândește”, apoi vorbește: altfel starea „vorbește” e suprascrisă cu „idle” (#157)
      voiceRef.current?.setThinking(false)
      voiceRef.current?.speak(r.reply)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Zirka nu răspunde acum. Încearcă din nou.')
      setThinking(false)
      voiceRef.current?.setThinking(false)
    }
  }, [messages])

  const voice = useZirkaVoice({ onFinal: ask })
  useEffect(() => {
    voiceRef.current = voice
  }, [voice])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight })
  }, [messages, voice.interim])

  const state: OrbState = voice.listening ? 'listening' : thinking ? 'thinking' : voice.speaking ? 'speaking' : 'idle'
  const voiceError = voice.error
  // #157: cât vorbește Zirka, o apăsare îl oprește și ascultă imediat (omul vrea să-i răspundă).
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

  // dacă browserul nu anunță finalul vocii (Chrome, la texte lungi), nu lăsăm sfera blocată pe „vorbește”
  const lastReply = [...messages].reverse().find((m) => m.role === 'assistant')?.content ?? ''
  useEffect(() => {
    if (!voice.speaking) return
    const t = window.setTimeout(() => voice.stop(), 6000 + lastReply.length * 90)
    return () => window.clearTimeout(t)
  }, [voice, voice.speaking, lastReply])
  const send = (e: FormEvent) => {
    e.preventDefault()
    void ask(text)
    setText('')
  }
  const last = [...messages].reverse().find((m) => m.role === 'assistant')

  return (
    <div className="wz hud-bg min-h-full text-ink">
      <section className="mx-auto flex max-w-3xl flex-col items-center px-4 py-10 text-center">
        <p className="hud-label">WAVEZ · asistentul tău</p>
        <h1 className="mt-1 text-5xl font-extrabold tracking-tight">Zirka</h1>

        <div className="mt-6"><HudOrb state={state} level={voice.level} size={260} /></div>
        <p className="hud-label mt-2" aria-live="polite">{ORB_LABEL[state]}</p>

        {/* ce se spune apare și scris */}
        <div ref={logRef} aria-live="polite" className="mt-5 max-h-60 w-full space-y-3 overflow-y-auto text-left">
          {messages.length === 0 && !voice.interim && (
            <p className="text-center text-muted">Apasă microfonul și întreabă: unde ți-e prietenul, cine cântă, unde e apă.</p>
          )}
          {messages.slice(-4).map((m, i) => (
            <div key={i} className={m.role === 'user' ? 'text-right' : ''}>
              <span className={`inline-block max-w-[90%] rounded-2xl px-4 py-2.5 text-sm ${m.role === 'user' ? 'bg-[#22d3ee]/15 text-[#a5f3fc]' : 'hud-panel'}`}>
                {m.role === 'assistant' ? <RichText text={m.content} /> : m.content}
              </span>
            </div>
          ))}
          {voice.interim && voice.listening && <p className="text-right text-sm italic text-muted">{voice.interim}…</p>}
        </div>
        {(error || voiceError) && <p role="alert" className="mt-3 rounded-xl bg-danger-soft px-4 py-2 text-sm text-danger">{error ?? voiceError}</p>}

        {actions.map((a) => a.type === 'discount' && (
          <DiscountCard key={a.code} offer={{ code: a.code, percent: a.percent, expires_at: a.expires_at, label: a.label }}
            onApply={cart && cart.items.length > 0 ? () => applyCoupon(a.code) : undefined} />
        ))}
        {actions.some((a) => a.type !== 'discount' && a.type !== 'add_to_cart') && (
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {actions.map((a, i) => {
              const to = a.type === 'navigate' ? a.path : a.type === 'locate' ? `/prieteni?om=${a.user_id}` : a.type === 'open_event' ? `/eveniment/${a.slug}` : a.type === 'show_place' ? `/harta?loc=${a.slug}` : null
              return to && <Link key={i} to={to} className="flex min-h-11 items-center rounded-full border border-[#22d3ee]/50 px-4 text-sm font-bold text-[#67e8f9] hover:bg-[#22d3ee]/10">{a.label}</Link>
            })}
          </div>
        )}

        <div className="mt-8 flex items-center gap-4">
          <button type="button" onClick={() => setTyping((t) => !t)} aria-pressed={typing}
            className="grid size-12 place-items-center rounded-full border border-line-strong text-muted hover:border-[#22d3ee] hover:text-ink">
            <Keyboard size={20} aria-hidden="true" /><span className="sr-only">Scrie în loc să vorbești</span>
          </button>
          <button type="button" onClick={mic} disabled={thinking}
            className={`grid size-20 place-items-center rounded-full shadow-[0_0_40px_-8px_#22d3ee] transition-colors disabled:opacity-60 ${voice.listening ? 'bg-danger text-white' : 'bg-[#22d3ee] text-[#020617] hover:bg-[#67e8f9]'}`}>
            {voice.listening ? <Square size={28} aria-hidden="true" /> : <Mic size={32} aria-hidden="true" />}
            <span className="sr-only">{voice.listening ? 'Oprește ascultarea' : voice.speaking ? 'Răspunde-i lui Zirka' : 'Vorbește cu Zirka'}</span>
          </button>
          <span className="size-12" aria-hidden="true" />
        </div>
        {!voice.canListen && <p className="mt-3 text-xs text-muted">Browserul tău nu ascultă vocea: scrie întrebarea mai jos.</p>}

        {(typing || !voice.canListen) && (
          <form onSubmit={send} className="mt-4 flex w-full max-w-md gap-2">
            <label htmlFor="zirka-text" className="sr-only">Întreabă-l pe Zirka</label>
            <input id="zirka-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Întreabă-l pe Zirka…"
              className="min-h-12 flex-1 rounded-full border border-line-strong bg-[#030712] px-5 text-sm" />
            <button type="submit" disabled={!text.trim() || thinking} className="grid size-12 place-items-center rounded-full bg-primary text-on-primary disabled:opacity-50">
              <Send size={18} aria-hidden="true" /><span className="sr-only">Trimite</span>
            </button>
          </form>
        )}
        {messages.length === 0 && (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => void ask(s)} className="rounded-full border border-line-strong px-4 py-2 text-sm hover:border-[#22d3ee]">{s}</button>
            ))}
          </div>
        )}
        {last && !voice.canSpeak && <p className="mt-3 text-xs text-muted">Browserul tău nu are voce: răspunsul e doar scris.</p>}
      </section>
    </div>
  )
}

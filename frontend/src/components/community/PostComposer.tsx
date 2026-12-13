// Owner: Robert (refăcut de Ayan, 13 dec). Formularul din care contul artistului publică pentru fani (doar rolul `artist`,
// doar pe hub-ul propriu; backend-ul verifică la fel). Apare pe pagina artistului și în Comunitate.
// Un singur câmp de scris: prima frază devine titlul postării, restul e textul de sub el. Dedesubt, ca autocolantele din
// story, unul din cele 10 widgeturi; fiecare cere doar ce îi trebuie (variantele sondajului, ora, locul), direct în el.
import { Check, ChevronDown, Lock, Plus, Send, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPost, getEvents, getPlaces } from '../../api/client'
import type { EventSummary, Place, Post, PostKind } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { ArtistAvatar } from './Avatar'

type WidgetKind = 'question' | 'poll' | 'quiz' | 'slider' | 'countdown' | 'event' | 'meetup' | 'reactions' | 'challenge' | 'giveaway'
const WIDGETS: { kind: WidgetKind; label: string; emoji: string; hint: string; grad: string }[] = [
  { kind: 'question', label: 'Întrebare', emoji: '💬', hint: 'Ce piese vreți să cânt diseară?', grad: 'from-pop-pink to-pop-coral' },
  { kind: 'poll', label: 'Sondaj', emoji: '📊', hint: 'Cu ce piesă închidem concertul?', grad: 'from-pop-cyan to-pop-lime' },
  { kind: 'quiz', label: 'Quiz', emoji: '🧠', hint: 'În ce oraș am scris prima piesă?', grad: 'from-pop-sun to-pop-coral' },
  { kind: 'slider', label: 'Slider', emoji: '🔥', hint: 'Cât de pregătiți sunteți pentru diseară?', grad: 'from-pop-pink to-pop-sun' },
  { kind: 'countdown', label: 'Numărătoare', emoji: '⏳', hint: 'Concertul de pe Promenadă începe în', grad: 'from-pop-cyan to-pop-pink' },
  { kind: 'event', label: 'Bilete', emoji: '🎟️', hint: 'Ne vedem la concert! Biletele sunt aici', grad: 'from-pop-lime to-pop-cyan' },
  { kind: 'meetup', label: 'Întâlnire', emoji: '📍', hint: 'Semnez autografe după concert', grad: 'from-pop-lime to-pop-sun' },
  { kind: 'reactions', label: 'Reacții', emoji: '🤘', hint: 'Prima repetiție: gata. Cum sună?', grad: 'from-pop-coral to-pop-pink' },
  { kind: 'challenge', label: 'Provocare', emoji: '🎬', hint: 'Cântați refrenul cu mine și trimiteți clipul', grad: 'from-pop-coral to-pop-sun' },
  { kind: 'giveaway', label: 'Concurs', emoji: '🎁', hint: 'Câștigă două invitații în culise', grad: 'from-pop-sun to-pop-pink' },
]
/** Felurile de postare fără widget (textul simplu e „Noutate”). */
const PLAIN: { kind: PostKind; label: string }[] = [
  { kind: 'news', label: 'Noutate' },
  { kind: 'behind_scenes', label: 'Din culise' },
  { kind: 'merch_drop', label: 'Merch' },
  { kind: 'listening_party', label: 'Listening party' },
]
const SLIDER_EMOJI = ['🔥', '❤️', '😍', '🤘', '🎉', '😭']
const MAX = 2000

/** Prima frază (sau primul rând) e titlul, restul e textul de sub el. */
function split(text: string): { title: string; body: string } {
  const t = text.trim()
  const line = t.split('\n')[0]
  const m = /^(.{8,120}?[.!?…])(\s|$)/.exec(line)
  let title = (m ? m[1] : line).trim()
  if (title.length > 120) title = title.slice(0, 120).replace(/\s+\S*$/, '') + '…'
  const rest = t.slice(m ? m[1].length : line.length).trim()
  return { title, body: title.endsWith('…') ? t : rest }
}

/** Mâine la ora 21, în formatul câmpului datetime-local. */
function tomorrowAt(hour: number) {
  const d = new Date(Date.now() + 864e5)
  d.setHours(hour, 0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`
}

export default function PostComposer({ artistSlug, artistName, onPosted }: { artistSlug: string; artistName?: string; onPosted: (p: Post) => void }) {
  const { user } = useAuth()
  const [text, setText] = useState('')
  const [widget, setWidget] = useState<WidgetKind | null>(null)
  const [plain, setPlain] = useState<PostKind>('news')
  const [premiere, setPremiere] = useState(false)
  const [startsAt, setStartsAt] = useState(tomorrowAt(21))
  const [options, setOptions] = useState(['', ''])
  const [answer, setAnswer] = useState(0)
  const [winners, setWinners] = useState(1)
  const [emoji, setEmoji] = useState(SLIDER_EMOJI[0])
  const [eventSlug, setEventSlug] = useState('')
  const [placeSlug, setPlaceSlug] = useState('')
  const [hashtag, setHashtag] = useState('')
  const [events, setEvents] = useState<EventSummary[] | null>(null)
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  const kind: PostKind = widget ?? plain
  const meta = WIDGETS.find((w) => w.kind === widget)
  const name = artistName ?? (user?.first_name ? `${user.first_name}${user.last_name ? ` ${user.last_name}` : ''}` : 'Artist')
  useEffect(() => {
    if (widget === 'event' && !events) getEvents().then(setEvents, () => setEvents([]))
    if (widget === 'meetup' && !places) getPlaces().then(setPlaces, () => setPlaces([]))
    if (widget === 'challenge' && !hashtag) setHashtag(`VaraCu${(user?.first_name ?? 'Mine').replace(/\s+/g, '')}`)
  }, [widget, events, places, hashtag, user?.first_name])
  // câmpul crește cu textul, ca să nu derulezi într-o cutie mică
  useEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`
  }, [text])

  const pick = (w: WidgetKind) => {
    setWidget((cur) => (cur === w ? null : w))
    setMsg(null)
    area.current?.focus()
  }

  const send = async (e: FormEvent) => {
    e.preventDefault()
    const { title, body } = split(text)
    if (!title) return area.current?.focus()
    setBusy(true)
    setMsg(null)
    try {
      const timed = kind === 'listening_party' || kind === 'countdown' || kind === 'meetup'
      const p = await createPost(artistSlug, {
        kind, title, body,
        early_access_hours: premiere ? 24 : undefined,
        starts_at: timed && startsAt ? new Date(startsAt).toISOString() : undefined,
        options: kind === 'poll' || kind === 'quiz' ? options.map((o) => o.trim()).filter(Boolean) : undefined,
        answer: kind === 'quiz' ? answer : undefined,
        winners: kind === 'giveaway' ? winners : undefined,
        emoji: kind === 'slider' ? emoji : undefined,
        event_slug: kind === 'event' ? eventSlug : undefined,
        place_slug: kind === 'meetup' ? placeSlug : undefined,
        hashtag: kind === 'challenge' ? hashtag : undefined,
      })
      onPosted(p)
      setText('')
      setOptions(['', ''])
      setAnswer(0)
      setWidget(null)
      setMsg({ ok: true, text: premiere ? 'Publicat. Abonații îl văd acum, ceilalți peste 24 h.' : 'Publicat. Abonații tăi au primit o notificare.' })
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Postarea n-a mers.' })
    } finally {
      setBusy(false)
    }
  }

  const input = 'min-h-11 w-full rounded-xl border border-white/15 bg-canvas/70 px-3 text-[15px] placeholder:text-faint focus:border-white/40 focus:outline-none'
  const ready = text.trim().length > 0 && (kind !== 'event' || !!eventSlug) && (kind !== 'meetup' || !!placeSlug)
    && ((kind !== 'poll' && kind !== 'quiz') || options.filter((o) => o.trim()).length >= 2)

  return (
    <form onSubmit={send} aria-label="Postează pentru fanii tăi" className="mb-6 overflow-hidden rounded-[28px] border border-line bg-surface">
      {/* câmpul de scris */}
      <div className="flex gap-3 p-4 sm:p-5">
        <ArtistAvatar slug={artistSlug} name={name} className="size-11 shrink-0 text-lg" />
        <div className="min-w-0 flex-1">
          <label htmlFor={`compune-${artistSlug}`} className="sr-only">Ce vrei să le spui fanilor</label>
          <textarea id={`compune-${artistSlug}`} ref={area} rows={2} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={meta?.hint ?? 'Ce vrei să le spui fanilor?'}
            className="block w-full resize-none bg-transparent pt-2 text-[18px] leading-snug placeholder:text-faint focus:outline-none" />
          {text.trim() && <p className="mt-1 text-[12px] text-faint">Prima frază e titlul postării.</p>}
        </div>
      </div>

      {/* widgetul ales, ca autocolantul din story, cu doar ce îi trebuie */}
      {meta && (
        <div className="px-4 sm:px-5">
          <div className={`rounded-[22px] bg-gradient-to-br ${meta.grad} p-[2px]`}>
            <div className="rounded-[20px] bg-surface/95 p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 font-semibold"><span aria-hidden="true" className="text-xl">{meta.emoji}</span>{meta.label}</p>
                <button type="button" onClick={() => setWidget(null)} aria-label="Scoate widgetul" className="grid size-9 place-items-center rounded-full text-muted hover:bg-subtle"><X size={16} aria-hidden="true" /></button>
              </div>
              <WidgetSettings kind={meta.kind} input={input} {...{ options, setOptions, answer, setAnswer, emoji, setEmoji, startsAt, setStartsAt, events, eventSlug, setEventSlug, places, placeSlug, setPlaceSlug, hashtag, setHashtag, winners, setWinners }} />
            </div>
          </div>
        </div>
      )}

      {/* autocolantele */}
      <div className="mt-3 border-t border-line pt-3">
        <p className="px-4 text-[13px] font-semibold text-muted sm:px-5">Adaugă un widget</p>
        <ul className="cm-scroll mt-2 flex gap-2 overflow-x-auto px-4 pb-3 sm:flex-wrap sm:overflow-visible sm:px-5" aria-label="Widgeturi">
          {WIDGETS.map((w) => {
            const on = widget === w.kind
            return (
              <li key={w.kind} className="shrink-0">
                <button type="button" aria-pressed={on} onClick={() => pick(w.kind)}
                  className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[14px] font-semibold transition-[background-color,border-color,transform] active:scale-95 ${on ? 'border-transparent bg-ink text-canvas' : 'border-line bg-canvas hover:border-line-strong'}`}>
                  <span aria-hidden="true">{w.emoji}</span>{w.label}
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      {/* jos: felul (fără widget), premiera și publicarea */}
      <div className="flex flex-wrap items-center gap-2 border-t border-line bg-canvas/40 px-4 py-3 sm:px-5">
        {!widget && (
          <div className="relative">
            <label className="sr-only" htmlFor={`fel-${artistSlug}`}>Felul postării</label>
            <select id={`fel-${artistSlug}`} value={plain} onChange={(e) => setPlain(e.target.value as PostKind)}
              className="min-h-10 appearance-none rounded-full border border-line bg-surface pr-8 pl-3.5 text-[13px] font-semibold">
              {PLAIN.map((p) => <option key={p.kind} value={p.kind}>{p.label}</option>)}
            </select>
            <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
          </div>
        )}
        {kind === 'listening_party' && (
          <input type="datetime-local" aria-label="Începe la" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="min-h-10 rounded-full border border-line bg-surface px-3.5 text-[13px]" />
        )}
        <button type="button" aria-pressed={premiere} onClick={() => setPremiere((v) => !v)}
          className={`flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold ${premiere ? 'border-primary bg-primary/15 text-ink' : 'border-line text-muted hover:text-ink'}`}>
          <Lock size={14} aria-hidden="true" /> Întâi pentru abonați{premiere && ' · 24 h'}
        </button>
        <span className="ml-auto text-[12px] tabular-nums text-faint">{text.length > MAX - 200 ? `${MAX - text.length}` : ''}</span>
        <button type="submit" disabled={busy || !ready}
          className="flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-black text-on-primary transition-[background-color,transform] hover:bg-primary-hover active:scale-95 disabled:opacity-50">
          <Send size={16} aria-hidden="true" /> {busy ? 'Se publică…' : 'Publică'}
        </button>
      </div>
      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={`flex items-center gap-2 border-t border-line px-4 py-2.5 text-sm sm:px-5 ${msg.ok ? 'text-success' : 'text-danger'}`}>
          {msg.ok && <Check size={16} aria-hidden="true" />}{msg.text}
        </p>
      )}
    </form>
  )
}

type Settings = {
  kind: WidgetKind
  input: string
  options: string[]; setOptions: (f: (o: string[]) => string[]) => void
  answer: number; setAnswer: (n: number) => void
  emoji: string; setEmoji: (e: string) => void
  startsAt: string; setStartsAt: (s: string) => void
  events: EventSummary[] | null; eventSlug: string; setEventSlug: (s: string) => void
  places: Place[] | null; placeSlug: string; setPlaceSlug: (s: string) => void
  hashtag: string; setHashtag: (s: string) => void
  winners: number; setWinners: (n: number) => void
}

/** Ce cere fiecare widget, direct în el. Întrebarea și reacțiile nu cer nimic în plus. */
function WidgetSettings(s: Settings) {
  switch (s.kind) {
    case 'question':
      return <p className="mt-2 text-sm text-muted">Fanii răspund anonim; tu vezi cele mai cerute răspunsuri și le arăți pe cele alese.</p>
    case 'reactions':
      return <p className="mt-2 text-2xl tracking-widest" aria-label="Reacțiile: 🔥 ❤️ 😂 😮 😭 🤘">🔥❤️😂😮😭🤘</p>
    case 'poll':
    case 'quiz':
      return (
        <div className="mt-3 space-y-2">
          {s.options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              {s.kind === 'quiz' && (
                <button type="button" onClick={() => s.setAnswer(i)} aria-pressed={s.answer === i} aria-label={`Varianta ${i + 1} e cea corectă`}
                  className={`grid size-10 shrink-0 place-items-center rounded-full border ${s.answer === i ? 'border-success bg-success text-canvas' : 'border-line text-faint hover:text-ink'}`}>
                  <Check size={16} aria-hidden="true" />
                </button>
              )}
              <input value={o} maxLength={80} aria-label={`Varianta ${i + 1}`} placeholder={`Varianta ${i + 1}`}
                onChange={(e) => s.setOptions((all) => all.map((x, j) => (j === i ? e.target.value : x)))} className={s.input} />
              {i >= 2 && (
                <button type="button" onClick={() => { s.setOptions((all) => all.filter((_, j) => j !== i)); if (s.answer >= i) s.setAnswer(0) }}
                  aria-label={`Scoate varianta ${i + 1}`} className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-subtle"><X size={16} aria-hidden="true" /></button>
              )}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            {s.options.length < 4 && (
              <button type="button" onClick={() => s.setOptions((all) => [...all, ''])} className="flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted hover:bg-subtle hover:text-ink">
                <Plus size={15} aria-hidden="true" /> Încă o variantă
              </button>
            )}
            {s.kind === 'quiz' && <span className="text-[12px] text-faint">Bifează răspunsul corect.</span>}
          </div>
        </div>
      )
    case 'slider':
      return (
        <div className="mt-3 flex flex-wrap gap-2">
          {SLIDER_EMOJI.map((e) => (
            <button key={e} type="button" aria-pressed={s.emoji === e} onClick={() => s.setEmoji(e)} aria-label={`Emoji ${e}`}
              className={`grid size-11 place-items-center rounded-full text-2xl transition-transform active:scale-90 ${s.emoji === e ? 'bg-ink/10 ring-2 ring-primary' : 'hover:bg-subtle'}`}>{e}</button>
          ))}
        </div>
      )
    case 'countdown':
      return (
        <label className="mt-3 block text-sm text-muted">Ajunge la zero pe
          <input type="datetime-local" value={s.startsAt} onChange={(e) => s.setStartsAt(e.target.value)} className={`${s.input} mt-1`} />
        </label>
      )
    case 'event':
      return (
        <select required value={s.eventSlug} onChange={(e) => s.setEventSlug(e.target.value)} aria-label="Evenimentul" className={`${s.input} mt-3`}>
          <option value="">{s.events ? 'Alege evenimentul' : 'Se încarcă…'}</option>
          {(s.events ?? []).map((ev) => <option key={ev.slug} value={ev.slug}>{ev.title}</option>)}
        </select>
      )
    case 'meetup':
      return (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <select required value={s.placeSlug} onChange={(e) => s.setPlaceSlug(e.target.value)} aria-label="Locul de pe hartă" className={s.input}>
            <option value="">{s.places ? 'Unde (locul de pe hartă)' : 'Se încarcă…'}</option>
            {(s.places ?? []).slice().sort((a, b) => a.name.localeCompare(b.name, 'ro')).map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
          </select>
          <input type="datetime-local" aria-label="Când" value={s.startsAt} onChange={(e) => s.setStartsAt(e.target.value)} className={s.input} />
        </div>
      )
    case 'challenge':
      return (
        <div className="mt-3 flex items-center gap-1 rounded-xl border border-white/15 bg-canvas/70 pl-3">
          <span className="text-lg font-bold text-muted" aria-hidden="true">#</span>
          <input value={s.hashtag} maxLength={30} aria-label="Hashtag-ul provocării" onChange={(e) => s.setHashtag(e.target.value.replace(/^#+/, ''))}
            className="min-h-11 w-full bg-transparent pr-3 text-[15px] focus:outline-none" />
        </div>
      )
    case 'giveaway':
      return (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">Câștigători:</span>
          {[1, 2, 3, 5].map((n) => (
            <button key={n} type="button" aria-pressed={s.winners === n} onClick={() => s.setWinners(n)}
              className={`grid size-10 place-items-center rounded-full text-sm font-bold ${s.winners === n ? 'bg-ink text-canvas' : 'border border-line hover:bg-subtle'}`}>{n}</button>
          ))}
          <span className="w-full text-[12px] text-faint">Participă doar abonații. Tragi la sorți din postare, când vrei.</span>
        </div>
      )
  }
}

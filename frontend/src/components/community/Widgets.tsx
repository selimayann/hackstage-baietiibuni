// Owner: Robert (scris de Ayan, 13 dec). Încă șapte widgeturi pe care artistul le pune pe o postare, pe lângă întrebare,
// sondaj și concurs (Interactions.tsx): quiz, slider cu emoji, numărătoare inversă, bilete, întâlnire pe hartă,
// reacții rapide și provocare cu clipuri. Fiecare răspuns al fanului întoarce postarea actualizată.
import { BellRing, CalendarPlus, Check, Clapperboard, MapPin, Ticket, Users, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { enterChallenge, reactPost, rsvpPost, slidePost, votePoll } from '../../api/client'
import type { Post } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { eventImage } from '../discovery/eventPhotos'
import { formatRon } from '../discovery/format'
import { toast } from '../ui/Toast'
import { compact, loginLink } from './useCommunity'

type Props = { post: Post; onChange?: (p: Post) => void }

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback)

/** Rulează o acțiune a fanului: cere contul, ține butonul ocupat, arată eroarea. */
function useAct(post: Post, onChange?: (p: Post) => void) {
  const { user } = useAuth()
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<Post>, ok?: { title: string; body?: string }) => {
    if (!user) return nav(loginLink())
    setBusy(true)
    try {
      onChange?.(await fn())
      if (ok) toast({ tone: 'success', ...ok })
    } catch (e) {
      toast({ tone: 'info', title: 'N-a mers', body: errorText(e, 'Încearcă din nou.') })
    } finally {
      setBusy(false)
    }
  }
  const owner = !!user && user.role === 'artist' && user.artist_slug === post.artist_slug
  return { run, busy, owner, user }
}

export default function Widget({ post, onChange }: Props) {
  if (post.quiz) return <QuizBox post={post} onChange={onChange} />
  if (post.slider) return <SliderBox post={post} onChange={onChange} />
  if (post.countdown) return <CountdownBox post={post} onChange={onChange} />
  if (post.event) return <EventBox post={post} />
  if (post.meetup) return <MeetupBox post={post} onChange={onChange} />
  if (post.reactions) return <ReactionsBox post={post} onChange={onChange} />
  if (post.challenge) return <ChallengeBox post={post} onChange={onChange} />
  return null
}

// ------------------------------------------------------------------ quiz

function QuizBox({ post, onChange }: Props) {
  const q = post.quiz!
  const { run, busy, owner } = useAct(post, onChange)
  const done = q.my_answer !== null || owner
  const total = q.votes ? q.votes.reduce((a, b) => a + b, 0) : 0
  return (
    <div className="mt-4 space-y-2" role="group" aria-label="Quiz">
      {q.options.map((o, i) => {
        if (!done) {
          return (
            <button key={o} type="button" disabled={busy} onClick={() => run(() => votePoll(post.id, i))}
              className="flex min-h-12 w-full items-center rounded-2xl border border-line-strong px-4 text-left text-[15px] font-semibold transition-[background-color,transform] hover:bg-subtle active:scale-[0.98] disabled:opacity-60">
              {o}
            </button>
          )
        }
        const right = q.correct === i
        const mine = q.my_answer === i
        const pct = total ? Math.round(((q.votes?.[i] ?? 0) / total) * 100) : 0
        return (
          <div key={o} className={`relative overflow-hidden rounded-2xl border px-4 py-3 ${right ? 'border-success' : mine ? 'border-danger' : 'border-line'}`}>
            <span aria-hidden="true" className={`absolute inset-y-0 left-0 ${right ? 'bg-success/20' : 'bg-subtle'}`} style={{ width: `${pct}%` }} />
            <span className="relative flex items-center justify-between gap-3 text-[15px]">
              <span className="flex items-center gap-2 font-semibold">
                {right ? <Check size={16} aria-hidden="true" className="text-success" /> : mine ? <X size={16} aria-hidden="true" className="text-danger" /> : null}
                {o}
              </span>
              <span className="tabular-nums text-muted">{pct}%</span>
            </span>
          </div>
        )
      })}
      <p className="px-1 text-[13px] text-faint">
        {!done ? 'Alege un răspuns ca să vezi dacă ai ghicit.'
          : owner ? `${compact(total)} răspunsuri · ${q.right_pct ?? 0}% au ghicit`
          : q.my_answer === q.correct ? `Ai ghicit! ${q.right_pct ?? 0}% au răspuns corect.` : `Nu de data asta. ${q.right_pct ?? 0}% au ghicit.`}
      </p>
    </div>
  )
}

// ------------------------------------------------------------------ slider cu emoji

function SliderBox({ post, onChange }: Props) {
  const s = post.slider!
  const { run, busy, owner } = useAct(post, onChange)
  const [value, setValue] = useState(60)
  const done = s.my_value !== null || owner
  const shown = done ? (s.my_value ?? s.average ?? 0) : value
  return (
    <div className="mt-4 rounded-[24px] bg-gradient-to-br from-pop-pink/25 to-pop-sun/20 p-4 sm:p-5">
      <div className="relative pt-9">
        {/* emoji-ul urcă pe bară, mai mare cu cât e mai sus */}
        <span aria-hidden="true" className="pointer-events-none absolute top-0 -translate-x-1/2 select-none transition-[left,font-size] duration-150"
          style={{ left: `${shown}%`, fontSize: `${22 + shown / 6}px` }}>{s.emoji}</span>
        <input type="range" min={0} max={100} value={shown} disabled={done || busy} aria-label="Cât de mult"
          onChange={(e) => setValue(Number(e.target.value))}
          onPointerUp={() => !done && run(() => slidePost(post.id, value))}
          onKeyUp={(e) => !done && (e.key === 'Enter' || e.key === ' ') && run(() => slidePost(post.id, value))}
          className="h-3 w-full cursor-pointer appearance-none rounded-full bg-canvas/70 accent-[var(--color-pop-pink)] disabled:cursor-default" />
        {done && s.average !== null && (
          <span aria-hidden="true" className="absolute top-9 h-3 w-1 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${s.average}%` }} />
        )}
      </div>
      <p className="mt-3 text-[13px] text-muted">
        {done ? `Media: ${s.average ?? 0}% · ${compact(s.votes)} răspunsuri` : 'Trage și ridică degetul ca să răspunzi.'}
      </p>
    </div>
  )
}

// ------------------------------------------------------------------ numărătoarea inversă

function useNow(every = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(id)
  }, [every])
  return now
}

/** Un fișier .ics, ca momentul să intre în calendarul telefonului. */
function addToCalendar(title: string, at: string, place?: string) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const start = new Date(at)
  const end = new Date(start.getTime() + 60 * 60 * 1000)
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WAVEZ//RO', 'BEGIN:VEVENT', `UID:${start.getTime()}@wavez`, `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${title.replace(/[,;]/g, ' ')}`, ...(place ? [`LOCATION:${place}`] : []),
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
  a.download = 'wavez.ics'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function CountdownBox({ post, onChange }: Props) {
  const c = post.countdown!
  const now = useNow()
  const { run, busy } = useAct(post, onChange)
  const left = Math.max(0, new Date(c.at).getTime() - now)
  const parts: [number, string][] = [[Math.floor(left / 864e5), 'zile'], [Math.floor(left / 36e5) % 24, 'ore'], [Math.floor(left / 6e4) % 60, 'min'], [Math.floor(left / 1e3) % 60, 'sec']]
  return (
    <div className="mt-4 rounded-[24px] bg-gradient-to-br from-pop-cyan/25 to-pop-pink/15 p-4 text-center sm:p-5">
      {left > 0 ? (
        <div className="flex justify-center gap-2 sm:gap-3" role="timer" aria-live="off">
          {parts.map(([n, label]) => (
            <span key={label} className="min-w-[64px] rounded-2xl bg-canvas/70 px-2 py-2.5">
              <span className="block font-display text-3xl font-bold tabular-nums">{String(n).padStart(2, '0')}</span>
              <span className="block text-[12px] text-muted">{label}</span>
            </span>
          ))}
        </div>
      ) : (
        <p className="font-display text-2xl font-bold">A început!</p>
      )}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button type="button" disabled={busy} aria-pressed={c.mine} onClick={() => run(() => rsvpPost(post.id), c.mine ? undefined : { title: 'Te anunțăm', body: 'Afli în notificări când ajunge la zero.' })}
          className={`flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold ${c.mine ? 'bg-subtle text-ink' : 'bg-primary text-on-primary hover:bg-primary-hover'}`}>
          <BellRing size={16} aria-hidden="true" /> {c.mine ? 'Îți amintim' : 'Amintește-mi'}
        </button>
        <button type="button" onClick={() => addToCalendar(post.title, c.at)} className="flex min-h-11 items-center gap-2 rounded-full bg-canvas/70 px-5 text-sm font-semibold hover:bg-canvas">
          <CalendarPlus size={16} aria-hidden="true" /> În calendar
        </button>
      </div>
      <p className="mt-2 text-[13px] text-faint">{compact(c.count)} așteaptă</p>
    </div>
  )
}

// ------------------------------------------------------------------ biletele

function EventBox({ post }: { post: Post }) {
  const e = post.event
  if (!e) return null
  const photo = eventImage({ slug: e.slug, title: e.title }).photo
  const when = new Date(e.starts_at).toLocaleString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
  return (
    <Link to={`/eveniment/${e.slug}`} className="group mt-4 block overflow-hidden rounded-[24px] border border-line transition-colors hover:border-line-strong">
      <img src={e.poster_url || photo.sm} alt="" loading="lazy" decoding="async" className="aspect-[16/7] w-full object-cover" />
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-bold">{e.title}</p>
          <p className="text-sm text-muted">{when} · {e.location_name}</p>
        </div>
        <span className="flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-on-primary group-hover:bg-primary-hover">
          <Ticket size={16} aria-hidden="true" /> de la {formatRon(e.min_price)}
        </span>
      </div>
    </Link>
  )
}

// ------------------------------------------------------------------ întâlnirea pe hartă

function MeetupBox({ post, onChange }: Props) {
  const m = post.meetup!
  const { run, busy, owner } = useAct(post, onChange)
  const when = new Date(m.at).toLocaleString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
  return (
    <div className="mt-4 rounded-[24px] bg-gradient-to-br from-pop-lime/20 to-pop-cyan/15 p-4 sm:p-5">
      <p className="flex items-center gap-2 font-semibold"><MapPin size={18} aria-hidden="true" className="text-pop-lime" /> {m.place?.name ?? 'Pe hartă'}</p>
      <p className="mt-1 text-sm text-muted">{when}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {m.place && (
          <Link to={`/harta?loc=${m.place.slug}`} className="flex min-h-11 items-center gap-2 rounded-full bg-canvas/70 px-5 text-sm font-semibold hover:bg-canvas">
            <MapPin size={16} aria-hidden="true" /> Drumul pe hartă
          </Link>
        )}
        {!owner && (
          <button type="button" disabled={busy} aria-pressed={m.mine} onClick={() => run(() => rsvpPost(post.id))}
            className={`flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold ${m.mine ? 'bg-subtle text-ink' : 'bg-primary text-on-primary hover:bg-primary-hover'}`}>
            {m.mine ? <><Check size={16} aria-hidden="true" /> Vii</> : <><Users size={16} aria-hidden="true" /> Vin și eu</>}
          </button>
        )}
        <button type="button" onClick={() => addToCalendar(post.title, m.at, m.place?.name)} className="flex min-h-11 items-center gap-2 rounded-full bg-canvas/70 px-5 text-sm font-semibold hover:bg-canvas">
          <CalendarPlus size={16} aria-hidden="true" /> În calendar
        </button>
      </div>
      <p className="mt-2 text-[13px] text-faint">{compact(m.count)} vin</p>
    </div>
  )
}

// ------------------------------------------------------------------ reacțiile

function ReactionsBox({ post, onChange }: Props) {
  const r = post.reactions!
  const { run, busy } = useAct(post, onChange)
  const [burst, setBurst] = useState<string | null>(null)
  return (
    <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Reacții">
      {Object.entries(r.counts).map(([emoji, n]) => (
        <button key={emoji} type="button" disabled={busy} aria-pressed={r.mine === emoji}
          onClick={() => { setBurst(emoji); run(() => reactPost(post.id, emoji)) }}
          className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[15px] transition-[background-color,transform] active:scale-90 ${r.mine === emoji ? 'border-primary bg-primary/15' : 'border-line hover:bg-subtle'}`}>
          <span key={burst === emoji ? `${emoji}-${n}` : emoji} aria-hidden="true" className={burst === emoji ? 'cm-heart-pop inline-block' : 'inline-block'}>{emoji}</span>
          <span className="tabular-nums text-sm text-muted">{compact(n)}</span>
        </button>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ provocarea cu clipuri

function ChallengeBox({ post, onChange }: Props) {
  const c = post.challenge!
  const { run, busy, owner, user } = useAct(post, onChange)
  const [url, setUrl] = useState('')
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (url.trim()) run(() => enterChallenge(post.id, url.trim()), { title: 'Clipul a ajuns', body: 'Trece prin verificare, apoi apare la clipurile artistului.' }).then(() => setUrl(''))
  }
  return (
    <div className="mt-4 rounded-[24px] bg-gradient-to-br from-pop-coral/25 to-pop-pink/15 p-4 sm:p-5">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-display text-xl font-bold">#{c.hashtag}</span>
        <span className="text-[13px] text-muted">{compact(c.entries)} clipuri trimise</span>
      </p>
      {owner ? (
        <p className="mt-2 text-sm text-muted">Clipurile fanilor apar la „Clipuri”, pe pagina ta, după verificare.</p>
      ) : c.entered ? (
        <p className="mt-3 flex min-h-11 items-center gap-2 rounded-2xl bg-canvas/70 px-4 text-sm font-semibold"><Check size={18} aria-hidden="true" className="text-success" /> Ai trimis clipul tău.</p>
      ) : (
        <form onSubmit={send} className="mt-3 flex gap-2">
          <label className="sr-only" htmlFor={`clip-${post.id}`}>Linkul clipului tău</label>
          <input id={`clip-${post.id}`} type="url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={300}
            placeholder={user ? 'Linkul clipului (TikTok, Instagram, YouTube)' : 'Intră în cont ca să participi'}
            className="min-h-12 min-w-0 flex-1 rounded-2xl border border-line-strong bg-canvas/80 px-4 text-[15px]" />
          <button type="submit" disabled={busy || !url.trim()} className="flex min-h-12 shrink-0 items-center gap-2 rounded-2xl bg-primary px-4 font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50">
            <Clapperboard size={18} aria-hidden="true" /> Trimite
          </button>
        </form>
      )}
    </div>
  )
}

// Owner: Robert. „Vrei concert în orașul tău?”: votul „Vreau concert aici” la îndemâna fanului, fără să intre pe pagina
// fiecărui artist (în Comunitate, în dreapta, și din linkul de pe Acasă, /comunitate#vreau-concert).
// Aceleași date ca pagina artistului (hub.demand) și același vot (voteCity). Conturile de artist și de organizator nu votează.
import { Check, LogIn, MapPin, Megaphone, Ticket } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { voteCity } from '../../api/client'
import type { ArtistHub } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { formatDate } from '../discovery/format'
import { toast } from '../ui/Toast'
import { ArtistAvatar } from './Avatar'
import './community.css'
import { useHubs } from './hubs'
import { loginLink, type Loaded } from './useCommunity'

/** Ancora spre card, folosită de linkul de pe Acasă. */
const ANCHOR = 'vreau-concert'

const REGION = (() => {
  try {
    return new Intl.DisplayNames(['ro'], { type: 'region' })
  } catch {
    return null
  }
})()

/** Țara din profil (cod ISO, `RO`) cu numele din datele comunității (`România`). */
function countryName(code?: string | null) {
  if (!code) return null
  const c = code.toUpperCase()
  if (c === 'GB' || c === 'UK') return 'Marea Britanie'
  try {
    return REGION?.of(c) ?? null
  } catch {
    return null
  }
}

const smooth = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth') as ScrollBehavior

export default function CityVoteCard({ hubs: shared, className = '' }: {
  /** aceleași date ca restul paginii (Comunitate), ca să nu le cerem de două ori */
  hubs?: Loaded<ArtistHub[]>
  className?: string
}) {
  const { user } = useAuth()
  const own = useHubs(!shared)
  const hubs = shared ?? own
  const { hash } = useLocation()
  const ref = useRef<HTMLElement>(null)
  const [now] = useState(() => Date.now())
  const [pick, setPick] = useState<string | null>(null)
  const [city, setCity] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const list = useMemo(() => hubs.data ?? [], [hubs.data])
  const hub = list.find((h) => h.artist.slug === pick) ?? list.find((h) => h.subscribed) ?? list[0]

  // orașele în care se poate vota: cele cerute sau cu concert anunțat la artiștii cu hub (serverul le cunoaște pe toate)
  const cities = useMemo(() => {
    const m = new Map<string, string>()
    for (const h of list) {
      for (const d of h.demand) m.set(d.city, d.country)
      for (const t of h.tour) if (!t.event_slug) m.set(t.city, t.country)
    }
    return [...m].map(([name, country]) => ({ name, country })).sort((a, b) => a.name.localeCompare(b.name, 'ro'))
  }, [list])
  const home = countryName(user?.country)
  const near = home ? cities.filter((c) => c.country === home) : []
  const far = near.length ? cities.filter((c) => c.country !== home) : cities
  // orașul tău: cel pentru care ai mai votat (la oricare artist), până alegi altul
  const mine = useMemo(() => list.flatMap((h) => h.demand).find((d) => d.voted)?.city ?? '', [list])
  const chosen = city || mine

  // /comunitate#vreau-concert (linkul de pe Acasă): derulăm la card, și din nou cât timp pagina încă se mai încarcă
  const ready = !!hub
  useEffect(() => {
    if (hash !== `#${ANCHOR}` || !ready) return
    const go = (behavior: ScrollBehavior) => ref.current?.scrollIntoView({ behavior, block: 'start' })
    go(smooth())
    const ro = new ResizeObserver(() => go('auto'))
    ro.observe(document.body)
    const stop = () => ro.disconnect()
    const t = window.setTimeout(stop, 3000)
    const opts = { once: true, passive: true } as const
    window.addEventListener('wheel', stop, opts)
    window.addEventListener('touchstart', stop, opts)
    window.addEventListener('keydown', stop, { once: true })
    return () => {
      stop()
      window.clearTimeout(t)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchstart', stop)
      window.removeEventListener('keydown', stop)
    }
  }, [hash, ready])

  // artiștii și organizatorii nu votează (vor vedea cererea în Studio)
  if (user?.role && user.role !== 'fan') return null
  if (!hub || cities.length === 0) return null

  const a = hub.artist
  const rank = hub.demand.findIndex((d) => d.city === chosen)
  const row = rank >= 0 ? hub.demand[rank] : undefined
  const top = Math.max(1, ...hub.demand.map((d) => d.votes))
  const show = hub.tour.find((t) => !t.event_slug && t.city === chosen && new Date(t.date).getTime() >= now)

  const vote = async () => {
    if (!chosen || busy) return
    setBusy(true)
    setMsg(null)
    try {
      const next = await voteCity(a.slug, chosen)
      hubs.set((l) => l.map((h) => (h.artist.slug === a.slug ? { ...h, demand: next } : h)))
      setCity(chosen)
      setMsg(`Mulțumim! Votul tău pentru ${chosen} a fost numărat.`)
      toast({ title: `Ai votat pentru ${chosen}`, body: `${a.name} vede cererea în studio. +10 puncte.`, action: { to: '/puncte', label: 'Vezi punctele' }, tone: 'success' })
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Votul n-a mers.')
    } finally {
      setBusy(false)
    }
  }

  const option = (c: { name: string }) => <option key={c.name} value={c.name}>{c.name}</option>

  return (
    <section ref={ref} id={ANCHOR} aria-labelledby={`${ANCHOR}-titlu`} className={`scroll-mt-24 rounded-[28px] bg-surface p-5 ${className}`}>
      <h2 id={`${ANCHOR}-titlu`} className="flex items-center gap-2 font-display text-xl font-bold tracking-tight">
        <Megaphone size={20} aria-hidden="true" className="shrink-0 text-primary" /> Vrei concert în orașul tău?
      </h2>
      <p className="mt-1 text-[14px] text-muted">Votează și artistul vede unde e așteptat. +10 puncte pentru fiecare vot.</p>

      <fieldset className="mt-4">
        <legend className="mb-2 text-[13px] font-semibold text-faint">Artistul</legend>
        <div className="flex flex-wrap gap-2">
          {list.map((h) => {
            const on = h.artist.slug === a.slug
            return (
              <button key={h.artist.slug} type="button" aria-pressed={on} onClick={() => { setPick(h.artist.slug); setMsg(null) }}
                className={`flex min-h-10 items-center gap-2 rounded-full py-1 pr-3.5 pl-1 text-[13px] font-semibold transition-[background-color,color,transform] duration-150 active:scale-95 ${
                  on ? 'bg-ink text-canvas' : 'bg-subtle text-muted hover:bg-line-strong hover:text-ink'}`}>
                <ArtistAvatar slug={h.artist.slug} name={h.artist.name} className="size-8 text-sm" />
                {h.artist.name}
              </button>
            )
          })}
        </div>
      </fieldset>

      <label htmlFor={`${ANCHOR}-oras`} className="mt-4 mb-2 block text-[13px] font-semibold text-faint">Orașul</label>
      <div className="relative">
        <MapPin size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
        <select id={`${ANCHOR}-oras`} value={chosen} onChange={(e) => { setCity(e.target.value); setMsg(null) }}
          className="min-h-11 w-full appearance-none rounded-xl bg-canvas pr-4 pl-10 text-[15px] text-ink ring-1 ring-line ring-inset hover:ring-line-strong focus:ring-2 focus:ring-focus focus:outline-none [&_option]:bg-raised">
          <option value="">Alege orașul</option>
          {near.length > 0 ? (
            <>
              <optgroup label={`În ${home}`}>{near.map(option)}</optgroup>
              <optgroup label="Alte orașe">{far.map(option)}</optgroup>
            </>
          ) : far.map(option)}
        </select>
      </div>

      {/* rezultatul orașului ales, pentru artistul ales */}
      <div className="mt-3 min-h-11 text-[14px]" aria-live="polite">
        {!chosen ? (
          <p className="text-faint">Alege orașul și vezi pe ce loc e la {a.name}.</p>
        ) : show ? (
          <p className="flex gap-2 text-muted">
            <Ticket size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
            <span>{a.name} are deja concert anunțat în {chosen}: <strong className="text-ink">{formatDate(show.date, { day: 'numeric', month: 'long' })}</strong>, {show.venue}.</span>
          </p>
        ) : row ? (
          <div>
            <p className="flex justify-between gap-3">
              <span><strong className="text-ink">{chosen}</strong> <span className="text-muted">· locul {rank + 1} din {hub.demand.length}</span></span>
              <span className="tabular-nums text-muted">{row.votes} {row.votes === 1 ? 'vot' : 'voturi'}</span>
            </p>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${(100 * row.votes) / top}%` }} />
            </span>
          </div>
        ) : (
          <p className="text-muted">Încă niciun vot pentru {chosen} la {a.name}. Votul tău îl pune pe hartă.</p>
        )}
      </div>

      {!show && (
        !user ? (
          <Link to={loginLink()} className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-on-primary transition-transform hover:bg-primary-hover active:scale-[0.97]">
            <LogIn size={16} aria-hidden="true" /> Intră în cont ca să votezi
          </Link>
        ) : row?.voted ? (
          <p className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-full bg-subtle px-5 text-[15px] font-bold text-success">
            <Check size={16} aria-hidden="true" /> Ai votat pentru {chosen}
          </p>
        ) : (
          <button type="button" onClick={vote} disabled={!chosen || busy}
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-on-primary transition-transform hover:bg-primary-hover active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100">
            <MapPin size={16} aria-hidden="true" /> {busy ? 'Se votează…' : chosen ? `Vreau ${a.name} în ${chosen}` : 'Votează'}
          </button>
        )
      )}
      {msg && <p role="status" className="mt-2 text-[13px] text-muted">{msg}</p>}

      <Link to={`/artist/${a.slug}#${show ? 'turneu' : 'vreau'}`} className="mt-3 inline-block text-[14px] font-semibold text-link underline">
        {show ? `Turneul lui ${a.name}` : `Harta cererilor pentru ${a.name}`}
      </Link>
    </section>
  )
}

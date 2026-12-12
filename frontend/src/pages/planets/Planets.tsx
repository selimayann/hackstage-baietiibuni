// Owner: Robert. Task: docs/team/robert.md, „WAVEZ 2” (5). /planete: galaxia Talaz. Fiecare festival sau concert mare
// e o planetă; o alegi și aplicația se mută pe ea (alegerea se ține minte în localStorage și o anunțăm cu PLANET_EVENT).
// Planetele vin din getPlanets() (galaxia, Ayan); pagina planetei alese, din getPlanet(slug), cu evenimentele ei.
import { ArrowRight, CalendarDays, Check, Map as MapIcon, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getPlanet, getPlanets } from '../../api/client'
import type { Galaxy, PlanetDetail } from '../../api/types'
import { formatDate } from '../../components/discovery/format'
import '../../components/hud/hud.css'
import { choosePlanet, chosenPlanet, planetDates as dates } from '../../components/hud/people'

export default function Planets() {
  const nav = useNavigate()
  const [galaxy, setGalaxy] = useState<Galaxy | null>(null)
  const [detail, setDetail] = useState<PlanetDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [current, setCurrent] = useState(chosenPlanet)
  const [focus, setFocus] = useState(chosenPlanet)
  useEffect(() => {
    getPlanets().then(setGalaxy).catch(() => setError('Planetele nu se încarcă acum. Încearcă din nou.'))
  }, [])
  useEffect(() => {
    let alive = true
    getPlanet(focus).then((d) => alive && setDetail(d)).catch(() => alive && setDetail(null))
    return () => { alive = false }
  }, [focus])
  const planets = useMemo(() => galaxy?.planets ?? [], [galaxy])
  const sel = planets.find((p) => p.slug === focus)
  const live = (p: { status: string }) => p.status === 'live'

  // planeta live în față (jos, mai mare), celelalte pe orbite, în spate
  const placed = useMemo(() => {
    // planeta aleasă în față (jos, mai mare); celelalte pe orbite, în spate
    const front = planets.find((p) => p.slug === current) ?? planets[0]
    const rest = planets.filter((p) => p !== front)
    return [...rest.map((p, i) => ({ p, a: Math.PI + ((i + 0.5) / rest.length) * Math.PI, r: 120 + (i % 2) * 70, size: live(p) ? 20 : 15 })), ...(front ? [{ p: front, a: Math.PI / 2, r: 200, size: 30 }] : [])]
  }, [planets, current])

  const go = (slug: string) => {
    choosePlanet(slug)
    setCurrent(slug)
    nav('/')
  }

  return (
    <div className="hud-bg min-h-full text-ink">
      <section className="mx-auto max-w-6xl px-4 py-10">
        <p className="hud-label">WAVEZ · galaxia Talaz</p>
        <h1 className="mt-1 text-5xl font-black uppercase leading-none tracking-tighter sm:text-6xl">Alege planeta</h1>
        <p className="mt-3 max-w-2xl text-muted">{galaxy?.tagline ?? 'Fiecare festival sau concert mare din țară e o planetă, cu programul, harta și oamenii ei.'} Alegi una și WAVEZ se mută pe ea.</p>
        {error && <p role="alert" className="mt-3 text-danger">{error}</p>}

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_380px] lg:items-center">
          <div className="hud-panel p-4">
            <svg viewBox="0 20 460 380" className="h-auto w-full" role="group" aria-label="Sistemul de planete">
              <defs>
                <radialGradient id="talaz" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#fff7ed" /><stop offset="40%" stopColor="#fbbf24" /><stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
                </radialGradient>
              </defs>
              {[120, 150, 190].map((r) => <ellipse key={r} cx={230} cy={200} rx={r} ry={r * 0.45} fill="none" stroke="#22d3ee" strokeOpacity={0.15} strokeDasharray="3 6" />)}
              <circle cx={230} cy={200} r={36} fill="url(#talaz)" aria-hidden="true" />
              <text x={230} y={250} textAnchor="middle" fill="#67e8f9" fontSize="10" letterSpacing="3" opacity="0.8">{(galaxy?.name ?? 'Talaz').toUpperCase()}</text>
              {placed.map(({ p, a, r, size }) => {
                const x = 230 + r * Math.cos(a), y = 200 + r * 0.45 * Math.sin(a)
                const on = focus === p.slug
                return (
                  <g key={p.slug} role="button" tabIndex={0} aria-pressed={on} aria-label={`${p.name}, ${p.city}, ${dates(p)}${live(p) ? ', cu bilete' : ', anunțată'}`}
                    onClick={() => setFocus(p.slug)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setFocus(p.slug))}
                    className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-[#fde047]">
                    {current === p.slug && <circle className="hud-glow" cx={x} cy={y} r={size + 10} fill={p.color} opacity={0.25} />}
                    <circle cx={x} cy={y} r={size} fill={p.color} fillOpacity={live(p) ? 0.9 : 0.45} strokeDasharray={live(p) ? undefined : '3 3'} stroke={on ? '#fde047' : '#020617'} strokeWidth={on ? 3 : 1.5} />
                    <circle cx={x - size * 0.3} cy={y - size * 0.3} r={size * 0.35} fill="#fff" opacity={0.25} aria-hidden="true" />
                    <text x={x} y={y + size + 15} textAnchor="middle" fill="#e2e8f0" fontSize={current === p.slug ? 16 : 14} fontWeight="900" letterSpacing="1.5">{p.name}</text>
                    {current === p.slug && <text x={x} y={y + size + 28} textAnchor="middle" fill="#67e8f9" fontSize="9" fontWeight="700">EȘTI AICI</text>}
                  </g>
                )
              })}
            </svg>
          </div>

          {sel && (
            <div className="hud-panel p-6" aria-live="polite">
              <p className="hud-label" style={{ color: sel.color }}>{sel.kind === 'festival' ? 'Festival' : 'Concert mare'} · {live(sel) ? 'bilete în vânzare' : 'anunțată'}</p>
              <h2 className="mt-1 font-display text-5xl leading-none" style={{ color: sel.color }}>{sel.name}</h2>
              <p className="mt-2 font-bold">{sel.city} · {dates(sel)}</p>
              <p className="text-sm text-muted">{sel.venue}</p>
              <p className="mt-2 text-muted">{sel.tagline}</p>
              {sel.artists.length > 0 && <p className="mt-2 text-sm"><span className="text-muted">Cu: </span>{sel.artists.slice(0, 5).map((a, i) => <span key={a.slug}>{i > 0 && ', '}<Link to={`/artist/${a.slug}`} className="font-bold hover:underline">{a.name}</Link></span>)}</p>}
              {current === sel.slug ? (
                <p className="mt-5 flex items-center gap-2 font-bold text-[#67e8f9]"><Check size={18} aria-hidden="true" /> Ești pe planeta asta</p>
              ) : (
                <button type="button" onClick={() => go(sel.slug)} className="mt-5 flex items-center gap-2 rounded-full px-6 py-3 font-black uppercase text-[#020617]" style={{ background: sel.color }}>
                  Mergi pe {sel.name} <ArrowRight size={18} aria-hidden="true" />
                </button>
              )}
              <div className="mt-5 grid gap-2 text-sm">
                {detail?.slug === sel.slug && detail.events.length > 0 ? (
                  <>
                    <ul className="space-y-1.5">
                      {detail.events.slice(0, 3).map((e) => (
                        <li key={e.slug}><Link to={`/eveniment/${e.slug}`} className="flex items-baseline justify-between gap-3 rounded-lg px-1 py-1 hover:bg-white/5">
                          <span className="truncate font-bold">{e.title}</span><span className="shrink-0 text-xs text-muted">{formatDate(e.starts_at)}</span>
                        </Link></li>
                      ))}
                    </ul>
                    <Link to={`/evenimente?planet=${sel.slug}`} className="flex items-center gap-2 rounded-xl border border-line px-4 py-3 hover:border-[#22d3ee]"><CalendarDays size={16} aria-hidden="true" /> Programul ({sel.events_count})</Link>
                  </>
                ) : (
                  <p className="rounded-xl border border-dashed border-line-strong px-4 py-3 text-muted">Programul pentru {sel.name} se anunță în curând.</p>
                )}
                {sel.slug === 'valuri' && <Link to="/harta" className="flex items-center gap-2 rounded-xl border border-line px-4 py-3 hover:border-[#22d3ee]"><MapIcon size={16} aria-hidden="true" /> Harta</Link>}
                <Link to="/prieteni" className="flex items-center gap-2 rounded-xl border border-line px-4 py-3 hover:border-[#22d3ee]"><Users size={16} aria-hidden="true" /> Găsește-ți oamenii</Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

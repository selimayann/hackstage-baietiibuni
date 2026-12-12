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
    return [...rest.map((p, i) => ({ p, a: Math.PI + 0.3 + ((i + 0.5) / rest.length) * (Math.PI - 0.6), r: 135 + (i % 2) * 40, size: live(p) ? 20 : 15 })), ...(front ? [{ p: front, a: Math.PI / 2, r: 200, size: 30 }] : [])]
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
        <p className="mt-3 max-w-2xl text-muted">{galaxy?.tagline ?? 'Fiecare festival sau concert mare din țară e o planetă, cu programul, harta și oamenii ei. Alegi una și WAVEZ se mută pe ea.'}</p>
        {error && <p role="alert" className="mt-3 text-danger">{error}</p>}

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_380px] lg:items-center">
          <div className="hud-panel relative overflow-hidden p-2 sm:p-4">
            {/* desenul e decor; planetele se aleg cu butoanele de deasupra, cu numele ca text real (lizibil pe telefon) */}
            <svg viewBox="0 20 460 380" className="h-auto w-full" aria-hidden="true">
              <defs>
                <radialGradient id="talaz-core" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ffffff" /><stop offset="35%" stopColor="#fef3c7" /><stop offset="70%" stopColor="#fbbf24" /><stop offset="100%" stopColor="#f59e0b" />
                </radialGradient>
                <radialGradient id="talaz-corona" cx="50%" cy="50%" r="50%">
                  <stop offset="40%" stopColor="#fbbf24" stopOpacity="0.45" /><stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
                </radialGradient>
                {/* textura: benzi (gigante gazoase) și rocă (planete mici) */}
                <filter id="tex-bands" x="0" y="0" width="100%" height="100%">
                  <feTurbulence type="fractalNoise" baseFrequency="0.012 0.22" numOctaves="2" seed="4" />
                  <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.9 -0.25" />
                </filter>
                <filter id="tex-rock" x="0" y="0" width="100%" height="100%">
                  <feTurbulence type="fractalNoise" baseFrequency="0.18" numOctaves="3" seed="9" />
                  <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.7 -0.2" />
                </filter>
                {planets.map((p) => (
                  <g key={p.slug}>
                    {/* lumina vine dinspre soare (stânga-sus): partea de zi în culoarea planetei, partea de noapte aproape neagră */}
                    <radialGradient id={`pl-${p.slug}`} cx="32%" cy="30%" r="78%">
                      <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                      <stop offset="14%" stopColor={p.color} />
                      <stop offset="62%" stopColor={p.color} stopOpacity="0.85" />
                      <stop offset="100%" stopColor="#020617" />
                    </radialGradient>
                    <radialGradient id={`atm-${p.slug}`} cx="50%" cy="50%" r="50%">
                      <stop offset="78%" stopColor={p.color} stopOpacity="0" /><stop offset="88%" stopColor={p.color} stopOpacity="0.35" /><stop offset="100%" stopColor={p.color} stopOpacity="0" />
                    </radialGradient>
                  </g>
                ))}
              </defs>
              {/* stele mici, deterministe */}
              {Array.from({ length: 70 }, (_, i) => {
                const h = (i * 2654435761) >>> 0
                return <circle key={i} cx={h % 460} cy={20 + ((h >>> 9) % 380)} r={(h >>> 3) % 7 === 0 ? 1.3 : 0.7} fill="#e2e8f0" opacity={0.15 + ((h >>> 5) % 50) / 100} />
              })}
              {[120, 150, 190].map((r) => <ellipse key={r} cx={230} cy={200} rx={r} ry={r * 0.45} fill="none" stroke="#22d3ee" strokeOpacity={0.12} strokeDasharray="3 6" />)}
              <circle className="hud-glow" cx={230} cy={200} r={62} fill="url(#talaz-corona)" />
              <circle cx={230} cy={200} r={30} fill="url(#talaz-core)" />
              {placed.map(({ p, a, r, size }, i) => {
                const x = 230 + r * Math.cos(a), y = 200 + r * 0.45 * Math.sin(a)
                const ringed = i % 2 === 1 // un inel la fiecare a doua planetă, ca să nu arate toate la fel
                const gas = size >= 20
                const ring = (half: 'back' | 'front') => (
                  <path d={half === 'back'
                    ? `M${x - size * 1.75},${y} A${size * 1.75},${size * 0.45} 0 0 1 ${x + size * 1.75},${y}`
                    : `M${x - size * 1.75},${y} A${size * 1.75},${size * 0.45} 0 0 0 ${x + size * 1.75},${y}`}
                    transform={`rotate(-12 ${x} ${y})`} fill="none" stroke={p.color} strokeOpacity={half === 'back' ? 0.35 : 0.75} strokeWidth={size * 0.16} strokeLinecap="round" />
                )
                return (
                  <g key={p.slug} opacity={live(p) ? 1 : 0.7}>
                    <circle cx={x} cy={y} r={size * 1.35} fill={`url(#atm-${p.slug})`} />
                    {ringed && ring('back')}
                    <clipPath id={`clip-${p.slug}`}><circle cx={x} cy={y} r={size} /></clipPath>
                    <circle cx={x} cy={y} r={size} fill={`url(#pl-${p.slug})`} />
                    <rect x={x - size} y={y - size} width={size * 2} height={size * 2} filter={`url(#${gas ? 'tex-bands' : 'tex-rock'})`} clipPath={`url(#clip-${p.slug})`} opacity={0.55} />
                    {/* terminatorul: umbra de noapte, mai moale decât gradientul */}
                    <circle cx={x + size * 0.35} cy={y + size * 0.3} r={size} fill="#020617" opacity={0.35} clipPath={`url(#clip-${p.slug})`} />
                    {ringed && ring('front')}
                    {focus === p.slug && <circle cx={x} cy={y} r={size + 6} fill="none" stroke="#fde047" strokeWidth={2} strokeDasharray="4 4" />}
                  </g>
                )
              })}
            </svg>
            <p className="pointer-events-none absolute left-1/2 top-[57%] -translate-x-1/2 text-[11px] font-black uppercase tracking-[0.3em] text-[#67e8f9]/80">{galaxy?.name ?? 'Talaz'}</p>
            {placed.map(({ p, a, r, size }) => {
              const x = 230 + r * Math.cos(a), y = 200 + r * 0.45 * Math.sin(a)
              const on = focus === p.slug
              return (
                <button key={p.slug} type="button" onClick={() => setFocus(p.slug)} aria-pressed={on}
                  aria-label={`${p.name}, ${p.city}, ${dates(p)}${live(p) ? ', cu bilete' : ', anunțată'}${current === p.slug ? ', ești aici' : ''}`}
                  className="absolute flex -translate-x-1/2 flex-col items-center rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#fde047]"
                  style={{ left: `${(x / 460) * 100}%`, top: `${((y - size - 20) / 380) * 100}%`, width: `max(4.5rem, ${((size * 2.4) / 460) * 100}%)`, paddingTop: `${((size * 2) / 380) * 100}%` }}>
                  <span className={`mt-1 whitespace-nowrap font-display leading-none tracking-wide ${current === p.slug ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'}`} style={{ color: on ? p.color : '#e2e8f0' }}>{p.name}</span>
                  {current === p.slug ? <span className="text-[10px] font-black uppercase tracking-wider text-[#67e8f9]">ești aici</span>
                    : !live(p) && <span className="text-[10px] font-bold uppercase tracking-wider text-muted">în curând</span>}
                </button>
              )
            })}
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

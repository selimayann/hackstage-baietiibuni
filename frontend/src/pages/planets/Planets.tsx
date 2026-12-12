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
import PlanetSphere, { type PlanetLook } from '../../components/hud/PlanetSphere'
import '../../components/discovery/type.css'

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

  // scena: planeta aleasă mare, în față; celelalte pe un arc, în spate, mai mici (perspectivă)
  const LOOKS: PlanetLook[] = ['swirl', 'bands', 'rock', 'bands', 'swirl']
  const placed = useMemo(() => {
    const front = planets.find((p) => p.slug === current) ?? planets[0]
    const rest = planets.filter((p) => p !== front)
    const back = rest.map((p, i) => {
      const t = rest.length === 1 ? 0.5 : i / (rest.length - 1) // 0..1, de la stânga la dreapta
      return { p, x: 12 + t * 76, y: 24 + Math.abs(t - 0.5) * 16, size: live(p) ? 11 : 9, z: 1 }
    })
    return [...back, ...(front ? [{ p: front, x: 50, y: 66, size: 19, z: 5 }] : [])]
  }, [planets, current])
  const go = (slug: string) => {
    choosePlanet(slug)
    setCurrent(slug)
    nav('/')
  }

  return (
    <div className="wz hud-bg min-h-full text-ink">
      <section className="mx-auto max-w-6xl px-4 py-10">
        <p className="hud-label">WAVEZ · galaxia Talaz</p>
        <h1 className="mt-1 text-5xl font-extrabold leading-none tracking-tight sm:text-6xl">Alege planeta</h1>
        <p className="mt-3 max-w-2xl text-muted">{galaxy?.tagline ?? 'Fiecare festival sau concert mare din țară e o planetă, cu programul, harta și oamenii ei. Alegi una și WAVEZ se mută pe ea.'}</p>
        {error && <p role="alert" className="mt-3 text-danger">{error}</p>}

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_380px] lg:items-center">
          <div className="planet-stage aspect-[4/5] w-full sm:aspect-[16/11]">
            {placed.map(({ p, x, y, size, z }, i) => {
              const on = focus === p.slug
              const look = LOOKS[planets.indexOf(p) % LOOKS.length]
              return (
                <button key={p.slug} type="button" onClick={() => setFocus(p.slug)} aria-pressed={on}
                  aria-label={`${p.name}, ${p.city}, ${dates(p)}${live(p) ? ', cu bilete' : ', anunțată'}${current === p.slug ? ', ești aici' : ''}`}
                  className="group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-3xl bg-transparent p-2 outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-white/80"
                  style={{ left: `${x}%`, top: `${y}%`, width: `${size + 6}%`, zIndex: z, opacity: live(p) || on ? 1 : 0.8 }}>
                  <PlanetSphere color={p.color} look={look} ring={planets.indexOf(p) % 2 === 1} seed={planets.indexOf(p) * 7 + 3} size="100%" selected={on} delay={i * 1.3} />
                  <span className={`mt-[14%] whitespace-nowrap text-center font-black uppercase leading-none tracking-[0.08em] drop-shadow-[0_2px_8px_rgb(0_0_0/0.6)] ${z > 1 ? 'text-xl sm:text-2xl' : 'text-xs sm:text-sm'}`}
                    style={{ color: on ? '#fff' : 'rgb(255 255 255 / 0.85)' }}>{p.name}</span>
                  <span className={`mt-1 whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.18em] sm:text-[11px] ${current === p.slug ? 'text-[#fde68a]' : 'text-white/60'}`}>
                    {current === p.slug ? 'ești aici' : live(p) ? p.city : 'în curând'}
                  </span>
                </button>
              )
            })}
            <p className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 text-[11px] font-bold uppercase tracking-[0.35em] text-white/55">galaxia {galaxy?.name ?? 'Talaz'}</p>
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
                <button type="button" onClick={() => go(sel.slug)} className="mt-5 flex items-center gap-2 rounded-full px-6 py-3 font-semibold text-[#020617]" style={{ background: sel.color }}>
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

// Owner: Robert. Task: docs/team/robert.md, „WAVEZ 2” (5). /planete: galaxia Talaz. Fiecare festival sau concert mare
// e o planetă; o alegi și aplicația se mută pe ea (alegerea se ține minte în localStorage și o anunțăm cu PLANET_EVENT).
// Planetele vin, deocamdată, din date de probă (components/hud/people.ts) până dă Ayan getPlanets().
import { ArrowRight, CalendarDays, Check, Map as MapIcon, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import '../../components/hud/hud.css'
import { DEMO_DATA, choosePlanet, chosenPlanet, getPlanets, type Planet } from '../../components/hud/people'

const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' })
const dates = (p: Planet) => (p.starts_at === p.ends_at ? fmt(p.starts_at) : `${fmt(p.starts_at)} – ${fmt(p.ends_at)}`)

export default function Planets() {
  const nav = useNavigate()
  const [planets, setPlanets] = useState<Planet[]>([])
  const [current, setCurrent] = useState(chosenPlanet)
  const [focus, setFocus] = useState(chosenPlanet)
  useEffect(() => {
    void getPlanets().then(setPlanets)
  }, [])
  const sel = planets.find((p) => p.slug === focus)

  // planeta live în față (jos, mai mare), celelalte pe orbite, în spate
  const placed = useMemo(() => {
    const live = planets.filter((p) => p.live), rest = planets.filter((p) => !p.live)
    return [...rest.map((p, i) => ({ p, a: Math.PI + ((i + 0.5) / rest.length) * Math.PI, r: 120 + (i % 2) * 70, size: 18 })), ...live.map((p) => ({ p, a: Math.PI / 2, r: 200, size: 30 }))]
  }, [planets])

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
        <p className="mt-3 max-w-2xl text-muted">Fiecare festival sau concert mare din țară e o planetă, cu programul, harta și oamenii ei. Alegi una și WAVEZ se mută pe ea.</p>
        {DEMO_DATA && <p className="mt-2 text-xs text-muted">Planetele în afară de VALURI sunt de probă: programul lor apare în curând.</p>}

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
              <text x={230} y={250} textAnchor="middle" fill="#67e8f9" fontSize="10" letterSpacing="3" opacity="0.8">TALAZ</text>
              {placed.map(({ p, a, r, size }) => {
                const x = 230 + r * Math.cos(a), y = 200 + r * 0.45 * Math.sin(a)
                const on = focus === p.slug
                return (
                  <g key={p.slug} role="button" tabIndex={0} aria-pressed={on} aria-label={`${p.name}, ${p.city}, ${dates(p)}${p.live ? ', acum' : ''}`}
                    onClick={() => setFocus(p.slug)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setFocus(p.slug))}
                    className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-[#fde047]">
                    {p.live && <circle className="hud-glow" cx={x} cy={y} r={size + 10} fill={p.color} opacity={0.25} />}
                    <circle cx={x} cy={y} r={size} fill={p.color} fillOpacity={0.9} stroke={on ? '#fde047' : '#020617'} strokeWidth={on ? 3 : 1.5} />
                    <circle cx={x - size * 0.3} cy={y - size * 0.3} r={size * 0.35} fill="#fff" opacity={0.25} aria-hidden="true" />
                    <text x={x} y={y + size + 15} textAnchor="middle" fill="#e2e8f0" fontSize={p.live ? 16 : 14} fontWeight="900" letterSpacing="1.5">{p.name}</text>
                    {current === p.slug && <text x={x} y={y + size + 28} textAnchor="middle" fill="#67e8f9" fontSize="9" fontWeight="700">EȘTI AICI</text>}
                  </g>
                )
              })}
            </svg>
          </div>

          {sel && (
            <div className="hud-panel p-6" aria-live="polite">
              <p className="hud-label" style={{ color: sel.color }}>{sel.kind === 'festival' ? 'Festival' : 'Concert mare'}{sel.live ? ' · acum' : ''}</p>
              <h2 className="mt-1 font-display text-5xl leading-none" style={{ color: sel.color }}>{sel.name}</h2>
              <p className="mt-2 font-bold">{sel.city} · {dates(sel)}</p>
              <p className="mt-2 text-muted">{sel.tagline}</p>
              {current === sel.slug ? (
                <p className="mt-5 flex items-center gap-2 font-bold text-[#67e8f9]"><Check size={18} aria-hidden="true" /> Ești pe planeta asta</p>
              ) : (
                <button type="button" onClick={() => go(sel.slug)} className="mt-5 flex items-center gap-2 rounded-full px-6 py-3 font-black uppercase text-[#020617]" style={{ background: sel.color }}>
                  Mergi pe {sel.name} <ArrowRight size={18} aria-hidden="true" />
                </button>
              )}
              <div className="mt-5 grid gap-2 text-sm">
                {sel.slug === 'valuri' ? (
                  <>
                    <Link to="/calendar" className="flex items-center gap-2 rounded-xl border border-line px-4 py-3 hover:border-[#22d3ee]"><CalendarDays size={16} aria-hidden="true" /> Programul</Link>
                    <Link to="/harta" className="flex items-center gap-2 rounded-xl border border-line px-4 py-3 hover:border-[#22d3ee]"><MapIcon size={16} aria-hidden="true" /> Harta</Link>
                  </>
                ) : (
                  <p className="rounded-xl border border-dashed border-line-strong px-4 py-3 text-muted">Programul și harta pentru {sel.name} apar în curând.</p>
                )}
                <Link to="/prieteni" className="flex items-center gap-2 rounded-xl border border-line px-4 py-3 hover:border-[#22d3ee]"><Users size={16} aria-hidden="true" /> Găsește-ți oamenii</Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

// Owner: Ayan. Galaxia întreagă, ca un sistem solar 3D: toate planetele se rotesc în jurul soarelui, cele din
// față sunt mai mari. Apeși o planetă ca să-i vezi detaliile, o pui la favorite (apare în selectorul de sus)
// sau te muți pe ea. Tragi cu degetul stânga-dreapta ca să rotești tot sistemul.
// Pozițiile se calculează într-un singur requestAnimationFrame și se scriu direct în stil (fără re-randări).
import { ArrowRight, CalendarDays, Check, Orbit, Plus, Star, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { getPlanet } from '../../api/client'
import type { Planet, PlanetDetail } from '../../api/types'
import { formatDate } from '../discovery/format'
import { planetDates } from '../hud/people'
import { MAIN_PLANET } from './favorites'
import './galaxy.css'
import PlanetOrb, { seedOf } from './PlanetOrb'

type Slot = { slug: string; ring: number; phase: number; speed: number; size: number }

function place(planets: Planet[]): { slots: Slot[]; rings: number[] } {
  const count = Math.min(6, Math.max(3, Math.ceil(planets.length / 2)))
  const rings = Array.from({ length: count }, (_, i) => 0.2 + (i / Math.max(1, count - 1)) * 0.27) // din lățime
  const slots = planets.map((p, i) => {
    const ring = i % count
    const onRing = Math.ceil((planets.length - ring) / count) // câte planete împart orbita asta
    return {
      // planetele de pe aceeași orbită stau la distanțe egale; planeta principală pornește din față
      slug: p.slug, ring, phase: Math.PI / 2 + ring * 1.15 + Math.floor(i / count) * ((Math.PI * 2) / onRing),
      speed: 0.17 - (ring / Math.max(1, count - 1)) * 0.11, // cele apropiate de soare merg mai repede
      size: p.slug === MAIN_PLANET ? 13 : p.status === 'live' ? 10.5 : 8.5, // % din lățime
    }
  })
  return { slots, rings }
}

export default function SolarSystem({ galaxyName, planets, current, favorites, onChoose, onToggleFavorite, canCreate = false }: {
  galaxyName: string | null
  planets: Planet[]
  current: string
  favorites: string[]
  onChoose: (slug: string) => void
  onToggleFavorite: (slug: string) => void
  /** organizatorii văd și drumul spre editorul de planete */
  canCreate?: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const nodes = useRef(new Map<string, HTMLElement>())
  const [focus, setFocus] = useState(current)
  const [detail, setDetail] = useState<PlanetDetail | null>(null)
  const [dims, setDims] = useState({ w: 0, h: 0 })
  const { slots, rings } = useMemo(() => place(planets), [planets])
  const live = useRef({ slots, rings, focus, spin: 0, vel: 0, drag: null as null | { x: number; spin: number; last: number; at: number; moved: boolean } })
  useEffect(() => { live.current.slots = slots; live.current.rings = rings; live.current.focus = focus })

  const sel = planets.find((p) => p.slug === focus) ?? planets[0]
  useEffect(() => {
    if (!sel) return
    let alive = true
    getPlanet(sel.slug).then((d) => alive && setDetail(d)).catch(() => alive && setDetail(null))
    return () => { alive = false }
  }, [sel])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setDims({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    let visible = true
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    io.observe(el)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0, last = performance.now(), t = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!visible || document.hidden) return
      const s = live.current
      if (!still) t += dt
      if (!s.drag) { s.spin += s.vel * dt; s.vel *= Math.pow(0.04, dt) }
      const w = el.clientWidth, h = el.clientHeight
      const tilt = Math.min(0.7, Math.max(0.3, (h / w) * 0.8)) // orbitele sunt mai rotunde pe un ecran înalt
      for (const slot of s.slots) {
        const node = nodes.current.get(slot.slug)
        if (!node) continue
        const a = slot.phase + t * slot.speed + s.spin
        const rx = w * s.rings[slot.ring]
        const sin = Math.sin(a)
        const depth = (sin + 1) / 2 // 0 = în spate, 1 = în față
        const scale = (0.66 + 0.5 * depth) * (slot.slug === s.focus ? 1.2 : 1)
        node.style.transform = `translate3d(${(w / 2 + rx * Math.cos(a)).toFixed(1)}px, ${(h / 2 + rx * tilt * sin).toFixed(1)}px, 0) translate(-50%, -42%) scale(${scale.toFixed(3)})`
        node.style.zIndex = String(10 + Math.round(depth * 80))
        node.style.opacity = (0.5 + 0.5 * depth).toFixed(2)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect() }
  }, [])

  // trasul cu degetul rotește sistemul; la ridicare mai merge puțin din inerție
  const onDown = (e: PointerEvent) => { live.current.drag = { x: e.clientX, spin: live.current.spin, last: e.clientX, at: performance.now(), moved: false }; live.current.vel = 0 }
  const onMove = (e: PointerEvent) => {
    const d = live.current.drag
    if (!d || !dims.w) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) > 6) d.moved = true
    const now = performance.now()
    live.current.spin = d.spin - (dx / dims.w) * Math.PI
    live.current.vel = -((e.clientX - d.last) / dims.w) * Math.PI / Math.max(0.008, (now - d.at) / 1000)
    d.last = e.clientX
    d.at = now
  }
  const dragged = useRef(false)
  const onUp = () => { dragged.current = !!live.current.drag?.moved; live.current.drag = null }
  const pick = (slug: string) => { if (!dragged.current) setFocus(slug); dragged.current = false }

  const tilt = dims.w ? Math.min(0.7, Math.max(0.3, (dims.h / dims.w) * 0.8)) : 0.45
  const isFav = sel ? favorites.includes(sel.slug) : false
  const go = (slug: string) => { onChoose(slug); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  return (
    <section id="galaxie" className="gx-space scroll-mt-16" aria-labelledby="galaxie-titlu">
      <div className="gx-stars gx-stars--far" aria-hidden="true" />
      <div className="mx-auto max-w-7xl px-4 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.3em] text-white/60">{planets.length} planete · rotește cu degetul</p>
            <h2 id="galaxie-titlu" className="mt-2 text-4xl font-black uppercase tracking-tighter sm:text-6xl">Galaxia {galaxyName ?? ''}</h2>
            <p className="mt-2 max-w-2xl text-white/70">Fiecare festival sau concert mare e o planetă. Apasă una ca să vezi ce e pe ea, pune-o la favorite sau mută-te acolo.</p>
          </div>
          {canCreate && (
            <Link to="/organizator/planete" className="flex items-center gap-2 rounded-full border border-white/35 px-5 py-3 font-bold uppercase tracking-wide hover:bg-white hover:text-[#04030d]">
              <Plus size={18} aria-hidden="true" /> Fă-ți planeta
            </Link>
          )}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px] lg:items-center">
          <div ref={box} className="gx-system" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp} onPointerCancel={onUp}>
            <svg className="gx-orbits" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {dims.w > 0 && rings.map((r, i) => (
                <ellipse key={i} cx="50" cy="50" rx={r * 100} ry={((r * dims.w * tilt) / dims.h) * 100} fill="none" stroke="rgb(255 255 255 / 0.26)" strokeWidth="1" strokeDasharray="2 5" vectorEffect="non-scaling-stroke" />
              ))}
            </svg>
            <div className="gx-sun" aria-hidden="true" />
            {planets.map((p) => {
              const slot = slots.find((s) => s.slug === p.slug)
              return (
                <button key={p.slug} type="button" ref={(n) => { if (n) nodes.current.set(p.slug, n); else nodes.current.delete(p.slug) }}
                  className={`gx-body ${focus === p.slug ? 'is-focus' : ''} ${current === p.slug ? 'is-here' : ''}`} style={{ width: `${slot?.size ?? 9}%` } as CSSProperties}
                  onClick={() => pick(p.slug)} aria-pressed={focus === p.slug}
                  aria-label={`${p.name}, ${p.city}, ${planetDates(p)}${p.status === 'live' ? ', cu bilete' : ', anunțată'}${current === p.slug ? ', ești aici' : ''}`}>
                  <PlanetOrb color={p.color} look={p.look} ring={p.ring} moons={Math.min(1, p.moons)} seed={seedOf(p.slug)} float={false} spin={60} />
                  <span className="gx-body-name text-white/80">{p.name}</span>
                </button>
              )
            })}
          </div>

          {sel && (
            <div className="gx-panel p-6" aria-live="polite">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.22em]" style={{ color: sel.color }}>
                {sel.kind === 'festival' ? 'Festival' : 'Concert mare'} · {sel.status === 'live' ? 'bilete în vânzare' : 'în curând'}{sel.custom ? ' · planetă nouă' : ''}
              </p>
              <h3 className="mt-1 text-5xl font-black uppercase leading-none tracking-tighter" style={{ color: sel.color }}>{sel.name}</h3>
              <p className="mt-2 font-bold">{sel.city} · {planetDates(sel)}</p>
              {sel.venue && <p className="text-sm text-white/60">{sel.venue}</p>}
              {sel.tagline && <p className="mt-2 text-white/75">{sel.tagline}</p>}
              {sel.owner_name && <p className="mt-1 text-sm text-white/60">Planeta lui {sel.owner_name}</p>}
              {sel.artists.length > 0 && (
                <p className="mt-2 text-sm"><span className="text-white/60">Cu: </span>
                  {sel.artists.slice(0, 5).map((a, i) => <span key={a.slug}>{i > 0 && ', '}<Link to={`/artist/${a.slug}`} className="font-bold underline-offset-2 hover:underline">{a.name}</Link></span>)}
                </p>
              )}
              <div className="mt-5 flex flex-wrap items-center gap-2">
                {current === sel.slug ? (
                  <p className="flex items-center gap-2 rounded-full border border-white/25 px-5 py-3 font-bold"><Check size={18} aria-hidden="true" /> Ești pe planeta asta</p>
                ) : (
                  <button type="button" onClick={() => go(sel.slug)} className="flex items-center gap-2 rounded-full px-6 py-3 font-black uppercase text-[#04030d]" style={{ background: sel.color }}>
                    Mergi pe {sel.name} <ArrowRight size={18} aria-hidden="true" />
                  </button>
                )}
                {sel.slug !== MAIN_PLANET && (
                  <button type="button" onClick={() => onToggleFavorite(sel.slug)} aria-pressed={isFav}
                    className={`flex items-center gap-2 rounded-full border px-5 py-3 font-bold ${isFav ? 'border-[#fde68a] text-[#fde68a]' : 'border-white/25 text-white/85 hover:border-white'}`}>
                    <Star size={18} aria-hidden="true" fill={isFav ? 'currentColor' : 'none'} /> {isFav ? 'La favorite' : 'Pune la favorite'}
                  </button>
                )}
              </div>
              <div className="mt-5 grid gap-2 text-sm">
                {detail?.slug === sel.slug && detail.events.length > 0 ? (
                  <>
                    <ul className="space-y-1">
                      {detail.events.slice(0, 3).map((e) => (
                        <li key={e.slug}><Link to={`/eveniment/${e.slug}`} className="flex items-baseline justify-between gap-3 rounded-lg px-1 py-1 hover:bg-white/5">
                          <span className="truncate font-bold">{e.title}</span><span className="shrink-0 text-xs text-white/60">{formatDate(e.starts_at)}</span>
                        </Link></li>
                      ))}
                    </ul>
                    <Link to={`/evenimente?planet=${sel.slug}`} className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 hover:border-white/50"><CalendarDays size={16} aria-hidden="true" /> Tot programul de pe {sel.name}</Link>
                  </>
                ) : (
                  <p className="rounded-xl border border-dashed border-white/25 px-4 py-3 text-white/65">Programul pentru {sel.name} se anunță în curând.</p>
                )}
                {sel.has_map && <Link to={sel.slug === MAIN_PLANET ? '/harta' : '/prieteni'} className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 hover:border-white/50"><Orbit size={16} aria-hidden="true" /> Harta planetei</Link>}
                <Link to="/prieteni" className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 hover:border-white/50"><Users size={16} aria-hidden="true" /> Găsește-ți oamenii</Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

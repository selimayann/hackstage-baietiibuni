// Owner: Ayan. „Aterizarea”: derulezi în jos din planeta aleasă și zbori spre ea, intri în atmosferă, treci
// printre scenele, zonele și serile de acolo, iar la capăt sunt biletele. Tot drumul e legat de derulare
// (secțiune înaltă, cu un ecran care rămâne pe loc); pozițiile se scriu direct în stil, fără re-randări.
// Cu „mișcare redusă” rămâne o listă simplă, cu aceleași opriri și același buton.
import { ArrowDown, ArrowRight, CalendarDays, MapPin, Mic2, Music, Sparkles, Tent, Ticket, Utensils, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { getPlanet, getZones } from '../../api/client'
import type { Planet, PlanetDetail, Zone } from '../../api/types'
import { formatDate } from '../discovery/format'
import { planetDates } from '../hud/people'
import { MAIN_PLANET } from './favorites'
import './galaxy.css'
import PlanetOrb, { seedOf } from './PlanetOrb'

type Stop = { icon: LucideIcon; kicker: string; title: string; text?: string; to?: string }

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const ease = (v: number) => v * v * (3 - 2 * v)

function zoneIcon(name: string): LucideIcon {
  const n = name.toLowerCase()
  if (/scen|stage|aren/.test(n)) return Music
  if (/mânc|manc|food|bar|berăr|berar|rest/.test(n)) return Utensils
  if (/camp|cort/.test(n)) return Tent
  return MapPin
}

/** Opririle de pe drum: cine cântă, zonele de pe hartă, serile cu bilete. O planetă fără program are doar ce se știe despre ea. */
function stopsOf(planet: Planet, detail: PlanetDetail | null, zones: Zone[]): Stop[] {
  const out: Stop[] = []
  if (planet.artists.length) out.push({ icon: Mic2, kicker: 'Pe scenă', title: planet.artists.slice(0, 3).map((a) => a.name).join(' · '), text: planet.artists.length > 3 ? `și încă ${planet.artists.length - 3}` : undefined, to: `/artist/${planet.artists[0].slug}` })
  const events = detail?.events ?? []
  const zs = zones.slice(0, 3)
  for (let i = 0; i < 3; i++) {
    const z = zs[i]
    if (z) out.push({ icon: zoneIcon(z.name), kicker: 'Pe planetă', title: z.name, text: 'O găsești pe hartă, cu aglomerația de acum.', to: planet.slug === MAIN_PLANET ? '/harta' : '/prieteni' })
    const e = events[i]
    if (e) out.push({ icon: CalendarDays, kicker: formatDate(e.starts_at, { weekday: 'long', day: 'numeric', month: 'long' }), title: e.title, text: e.location_name, to: `/eveniment/${e.slug}` })
  }
  if (!events.length) {
    out.push({ icon: MapPin, kicker: planet.kind === 'festival' ? 'Festival' : 'Concert mare', title: `${planet.city}${planet.venue ? ` · ${planet.venue}` : ''}`, text: planetDates(planet) })
    out.push({ icon: Sparkles, kicker: 'În curând', title: 'Programul se anunță în curând', text: planet.tagline })
  }
  return out.slice(0, 6)
}

export default function PlanetDive({ planet, ticketHref }: {
  planet: Planet | undefined
  /** biletele evenimentului din față de pe planeta asta */
  ticketHref?: string
}) {
  const root = useRef<HTMLElement>(null)
  const [detail, setDetail] = useState<PlanetDetail | null>(null)
  const [zones, setZones] = useState<Zone[]>([])
  const [still] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const slug = planet?.slug

  useEffect(() => {
    if (!slug) return
    let alive = true
    setDetail(null)
    setZones([])
    getPlanet(slug).then((d) => alive && setDetail(d)).catch(() => {})
    getZones(slug).then((z) => alive && setZones(z)).catch(() => {}) // zonele cer cont: fără ele rămân serile
    return () => { alive = false }
  }, [slug])

  const stops = useMemo(() => (planet ? stopsOf(planet, detail?.slug === planet.slug ? detail : null, zones) : []), [planet, detail, zones])

  useEffect(() => {
    const el = root.current
    if (!el || still) return
    const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)
    let raf = 0
    const update = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const p = clamp(-r.top / Math.max(1, r.height - window.innerHeight))
      const orb = q('.gx-dive-orb'), wash = q('.gx-dive-wash'), intro = q('.gx-dive-intro'), ground = q('.gx-dive-ground'), floor = q('.gx-dive-floor'), cta = q('.gx-dive-cta')
      // 0–0.3: zbori spre planetă până umple ecranul
      const zoom = ease(clamp(p / 0.3))
      if (orb) {
        orb.style.transform = `translate3d(0, ${(-zoom * 6).toFixed(2)}vh, 0) scale(${(1 + zoom * zoom * 15).toFixed(3)})`
        orb.style.opacity = (1 - clamp((p - 0.22) / 0.08)).toFixed(3)
        orb.style.visibility = p > 0.31 ? 'hidden' : 'visible'
      }
      if (intro) intro.style.opacity = (1 - clamp(p / 0.1)).toFixed(3)
      // 0.15–0.42: intrarea în atmosferă, în culoarea planetei
      if (wash) wash.style.opacity = (clamp((p - 0.14) / 0.14) * (1 - clamp((p - 0.3) / 0.12))).toFixed(3)
      // de la 0.3: zbori deasupra planetei
      if (ground) ground.style.opacity = (clamp((p - 0.28) / 0.1) * (1 - clamp((p - 0.9) / 0.1) * 0.55)).toFixed(3)
      if (floor) floor.style.backgroundPositionY = `${(p * 2600).toFixed(0)}px`
      const cards = el.querySelectorAll<HTMLElement>('.gx-dive-card')
      const n = cards.length
      const span = 0.2
      const step = n > 1 ? (0.5 - span) / (n - 1) : 0
      const side = Math.min(26, window.innerWidth < 700 ? 6 : 24)
      cards.forEach((card, i) => {
        const t = (p - (0.36 + i * step)) / span
        if (t <= 0 || t >= 1) { card.style.visibility = 'hidden'; return }
        card.style.visibility = 'visible'
        card.style.opacity = (t < 0.18 ? t / 0.18 : t > 0.78 ? (1 - t) / 0.22 : 1).toFixed(3)
        card.style.transform = `translate3d(${(i % 2 ? side : -side) * (0.35 + t * 0.65)}vw, ${(8 - t * 12).toFixed(2)}vh, ${(-1700 + t * t * 2150).toFixed(0)}px)`
        card.style.pointerEvents = t > 0.45 && t < 0.85 ? 'auto' : 'none'
      })
      // 0.86–1: aterizarea, cu biletele
      if (cta) {
        const c = ease(clamp((p - 0.86) / 0.09))
        cta.style.opacity = c.toFixed(3)
        cta.style.transform = `scale(${(0.86 + c * 0.14).toFixed(3)})`
        cta.style.pointerEvents = c > 0.6 ? 'auto' : 'none'
        cta.style.visibility = c > 0 ? 'visible' : 'hidden'
      }
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(update) }
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    update()
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf) }
  }, [still, stops.length, slug])

  if (!planet) return null
  const live = planet.status === 'live'
  const style = { '--pc': planet.color } as CSSProperties
  const cta = (
    <>
      <p className="text-xs font-extrabold uppercase tracking-[0.3em]" style={{ color: planet.color }}>Ai aterizat</p>
      <h2 id="aterizare-titlu" className="mt-2 text-5xl font-black uppercase leading-[0.92] tracking-tighter sm:text-7xl">{live ? <>Ia-ți locul pe<br />{planet.name}</> : planet.name}</h2>
      <p className="mx-auto mt-3 max-w-md text-white/75">{live ? `${planet.city} · ${planetDates(planet)}` : 'Programul se anunță în curând. Până atunci, vezi ce e pe celelalte planete.'}</p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        {live ? (
          <Link to={ticketHref ?? `/evenimente?planet=${planet.slug}`} className="flex items-center gap-2 rounded-full px-8 py-5 text-lg font-black uppercase tracking-wide text-[#04030d]" style={{ background: planet.color }}>
            <Ticket size={22} aria-hidden="true" /> Ia-ți bilet
          </Link>
        ) : (
          <a href="#galaxie" className="flex items-center gap-2 rounded-full px-8 py-5 text-lg font-black uppercase tracking-wide text-[#04030d]" style={{ background: planet.color }}>Toată galaxia <ArrowDown size={20} aria-hidden="true" /></a>
        )}
        {live && <Link to={`/evenimente?planet=${planet.slug}`} className="flex items-center gap-2 rounded-full border border-white/35 px-6 py-5 font-bold uppercase tracking-wide hover:bg-white hover:text-[#04030d]">Tot programul <ArrowRight size={18} aria-hidden="true" /></Link>}
      </div>
    </>
  )
  const card = (s: Stop, i: number) => {
    const body = (
      <>
        <span className="gx-dive-icon"><s.icon size={22} aria-hidden="true" /></span>
        <span className="mt-3 block text-[11px] font-extrabold uppercase tracking-[0.22em]" style={{ color: planet.color }}>{s.kicker}</span>
        <span className="mt-1 block text-2xl font-black leading-tight sm:text-3xl">{s.title}</span>
        {s.text && <span className="mt-1 block text-sm text-white/70">{s.text}</span>}
      </>
    )
    return s.to ? <Link key={i} to={s.to} className="gx-dive-card">{body}</Link> : <div key={i} className="gx-dive-card">{body}</div>
  }

  if (still) {
    return (
      <section ref={root} className="gx-part px-4 py-16" style={style} aria-labelledby="aterizare-titlu">
        <div className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-2">{stops.map(card)}</div>
        <div className="mx-auto mt-12 max-w-3xl text-center">{cta}</div>
      </section>
    )
  }
  return (
    <section ref={root} className="gx-part gx-dive" style={style} aria-labelledby="aterizare-titlu">
      <div className="gx-dive-stage">
        <div className="gx-dive-ground" aria-hidden="true"><div className="gx-dive-floor" /></div>
        <div className="gx-dive-wash" aria-hidden="true" />
        <div className="gx-dive-orb">
          <PlanetOrb key={planet.slug} color={planet.color} look={planet.look} ring={planet.ring} aura={planet.slug === MAIN_PLANET} logo={planet.logo} seed={seedOf(planet.slug)} float={false} spin={55} />
        </div>
        <p className="gx-dive-intro">
          <span className="block text-xs font-extrabold uppercase tracking-[0.3em] text-white/70">Derulează ca să aterizezi pe</span>
          <span className="mt-1 block text-3xl font-black uppercase tracking-tighter sm:text-5xl" style={{ color: planet.color }}>{planet.name}</span>
          <ArrowDown size={22} className="mx-auto mt-3 animate-bounce" aria-hidden="true" />
        </p>
        <div className="gx-dive-cards">{stops.map(card)}</div>
        <div className="gx-dive-cta">{cta}</div>
        <a href="#dupa-aterizare" className="gx-dive-skip">Sari peste zbor</a>
      </div>
    </section>
  )
}

// Owner: Onete. Task: docs/team/onete.md
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Clock, Droplets, HeartPulse, Users, X } from 'lucide-react'
import { getLive, getMyLocation, getPlaces, getZones } from '../../api/client'
import type { Place, PlaceCategory } from '../../api/types'
import { CrowdLegend, CrowdZones } from '../../components/festival/CrowdInfo'
import { useLive } from '../../components/festival/useLive'
import { CATEGORIES, CATEGORY_IDS, tint } from '../../components/places/categories'
import { nearestRoute, routeBetween, type Spot } from '../../components/places/route'
import RoutePanel from '../../components/places/RoutePanel'
import { useLoad } from '../../components/places/useLoad'
import { matches, plural } from '../../components/places/utils'
import { Button, cn, ErrorState, Input, PageSpinner } from '../../components/ui'

const FestivalMap = lazy(() => import('../../components/places/FestivalMap'))
const PlacesMap = lazy(() => import('../../components/places/PlacesMap'))
const NO_PLACES: Place[] = []
/** Categoriile până la care arătăm drumul cel mai scurt. */
const GOALS: PlaceCategory[] = ['water', 'medical']

export default function MapPage() {
  const [params, setParams] = useSearchParams()
  // `place` e parametrul din task, `loc` e cel folosit de asistent
  const placeSlug = params.get('place') ?? params.get('loc') ?? undefined
  // /harta?spre=water&de=scena-plajei: ruta de la un loc până la cel mai apropiat punct de apă
  const fromSlug = params.get('de')
  const [category, setCategory] = useState<PlaceCategory | null>(() => GOALS.find((g) => g === params.get('spre')) ?? null)
  const [crowd, setCrowd] = useState(false)
  const [real, setReal] = useState(false) // harta desenată sau cea reală, pentru drumul până acolo
  const live = useLive(getLive, 5, crowd)
  const [query, setQuery] = useState('')
  const { data, error, loading, reload } = useLoad('places', () => getPlaces())
  const places = data ?? NO_PLACES
  const goal = GOALS.find((g) => g === category)

  // /harta?spre=scena-plajei: drumul până la zona unui prieten, din locul meu (dacă mi-l împart) sau dintr-unul ales
  const zoneSlug = goal ? null : params.get('spre')
  const zoneTrip = useLoad(zoneSlug && `zona-${zoneSlug}`, async () => {
    const [list, me] = await Promise.all([getZones(), getMyLocation().catch(() => null)]) // fără cont nu avem locul
    const spots: Spot[] = list.map((z) => ({ slug: z.slug, name: z.name, map_xy: [z.x, z.y] }))
    return { to: spots.find((z) => z.slug === zoneSlug), me: spots.find((z) => z.slug === me?.place?.zone) }
  })
  const toZone = zoneTrip.data?.to
  const fromMe = !fromSlug && !!zoneTrip.data?.me

  const route = useMemo(() => {
    const from = places.find((p) => p.slug === fromSlug)
    if (toZone) {
      const start = from ?? zoneTrip.data?.me
      return start && routeBetween(start, toZone)
    }
    return from && goal && from.category !== goal ? nearestRoute(from, places.filter((p) => p.category === goal)) : undefined
  }, [places, fromSlug, goal, toZone, zoneTrip.data])
  const selectedSlug = toZone ? undefined : (route?.to.slug ?? placeSlug)
  const selected = places.find((p) => p.slug === selectedSlug)
  const list = useRef<HTMLUListElement>(null)

  const visible = useMemo(
    () =>
      places.filter(
        (p) =>
          p.slug === selectedSlug ||
          ((!category || p.category === category) &&
            matches(`${p.name} ${CATEGORIES[p.category].label} ${p.description ?? ''}`, query)),
      ),
    [places, category, query, selectedSlug],
  )

  // Cu aglomerația pornită, toți pinii ar acoperi zonele: rămân doar cei ceruți (categorie, căutare, loc ales).
  // Pe drumul către un prieten nu e nevoie de niciunul
  const zones = crowd ? live.data?.zones : undefined
  const pins = useMemo(
    () => (toZone ? NO_PLACES : crowd && !category && !query ? visible.filter((p) => p.slug === selectedSlug) : visible),
    [toZone, crowd, category, query, visible, selectedSlug],
  )

  const select = (slug: string | null) => setParams(slug ? { place: slug } : {}, { replace: true })

  /** Ruta se vede doar pe harta festivalului: cea reală nu știe aleile noastre. */
  const routeFrom = (slug: string, to: string) => {
    setCategory(GOALS.find((g) => g === to) ?? null)
    setQuery('')
    setReal(false)
    setParams(slug ? { spre: to, de: slug } : toZone ? { spre: to } : {}, { replace: true })
  }

  /** Butoanele mari: arată doar categoria asta, pe toată harta. A doua apăsare revine la toate locurile. */
  const show = (id: PlaceCategory) => {
    // Cu ruta pornită, trecerea de la apă la prim ajutor păstrează locul de plecare
    if (route && !fromMe && category !== id) return routeFrom(route.from.slug, id)
    setCategory(category === id ? null : id)
    setQuery('')
    select(null)
  }

  // Derulează doar lista, nu toată pagina, până la locul ales de pe hartă
  useEffect(() => {
    const box = list.current
    const row = box?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!box || !row) return
    const delta = row.getBoundingClientRect().top - box.getBoundingClientRect().top
    if (delta < 0 || delta > box.clientHeight - row.offsetHeight) box.scrollTop += delta
  }, [selected])

  return (
    <section className="mx-auto max-w-7xl px-[var(--m)] pt-6 pb-10 sm:pt-10">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <p className="inline-flex items-center gap-2 text-sm text-muted">
            <span aria-hidden className="size-1.5 rounded-full bg-primary" /> Festival
          </p>
          <h1 className="mt-2 font-display text-[28px] leading-none font-bold tracking-tight sm:text-[32px]">Harta stațiunii</h1>
        </div>
        <p className="max-w-[44ch] text-[15px] text-muted">Apă, prim ajutor, scene și mâncare, plus drumul până la ele.</p>
      </header>

      <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
        <QuickButton active={category === 'water'} icon={Droplets} onClick={() => show('water')}>Unde e apă</QuickButton>
        <QuickButton active={category === 'medical'} icon={HeartPulse} onClick={() => show('medical')}>Prim ajutor</QuickButton>
        <QuickButton active={crowd} icon={Users} onClick={() => setCrowd(!crowd)}>Aglomerație</QuickButton>
      </div>

      {goal && data && <RoutePanel goal={goal} places={places} from={route?.from.slug ?? ''} route={route} onFrom={(slug) => routeFrom(slug, goal)} />}
      {toZone && data && (
        <RoutePanel goal={toZone} places={places} from={fromMe ? '' : (route?.from.slug ?? '')} fromMe={fromMe} route={route} onFrom={(slug) => routeFrom(slug, toZone.slug)} onClose={() => select(null)} />
      )}
      {zoneSlug && zoneTrip.error !== undefined && <ErrorState className="mt-4" error={zoneTrip.error} onRetry={zoneTrip.reload} />}
      {zoneTrip.data && !toZone && (
        <p role="alert" className="mt-4 rounded-2xl bg-warning-soft p-3 text-warning">Zona căutată nu este pe hartă.</p>
      )}

      {crowd && live.data && <CrowdLegend live={live.data} />}
      {crowd && !live.data && live.error !== undefined && <ErrorState className="mt-4" error={live.error} onRetry={live.reload} />}

      <div className="mt-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full sm:max-w-sm">
            <Input
              label="Caută pe hartă"
              hideLabel
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                select(null)
              }}
              placeholder="Caută un loc, de exemplu plăcinte"
            />
          </div>
          <div role="group" aria-label="Felul hărții" className="flex rounded-full bg-surface p-1 max-sm:w-full">
            <Segment active={!real} onClick={() => setReal(false)}>Harta festivalului</Segment>
            <Segment active={real} onClick={() => { setReal(true); if (route) select(null) }}>Harta reală</Segment>
          </div>
        </div>
        <div role="group" aria-label="Categorii" className="-mx-[var(--m)] flex gap-2 overflow-x-auto px-[var(--m)] py-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">
          <Filter active={!category} onClick={() => { setCategory(null); select(null) }}>Toate</Filter>
          {CATEGORY_IDS.map((id) => {
            const { label, icon: Icon } = CATEGORIES[id]
            return (
              <Filter
                key={id}
                active={category === id}
                onClick={() => {
                  setCategory(category === id ? null : id)
                  select(null)
                }}
              >
                <Icon aria-hidden className="size-4" style={category === id ? undefined : { color: tint(id) }} /> {label}
              </Filter>
            )
          })}
        </div>
      </div>

      {error !== undefined && <ErrorState className="mt-4" error={error} onRetry={reload} />}
      {loading && <PageSpinner label="Se încarcă harta…" />}
      {data && (
        <>
          {selectedSlug && !selected && (
            <p role="alert" className="mt-4 rounded-2xl bg-warning-soft p-3 text-warning">
              Locul căutat nu este pe hartă. Alege unul din listă.
            </p>
          )}
          <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-4">
            <Suspense fallback={<div className="aspect-[1000/640] rounded-[28px] bg-surface"><PageSpinner label="Se încarcă harta…" /></div>}>
              {real ? (
                <div className="h-[55vh] overflow-hidden rounded-[28px] bg-surface lg:h-[70vh]">
                  <PlacesMap places={pins} selectedSlug={selectedSlug} onSelect={select} zones={zones} />
                </div>
              ) : (
                <FestivalMap all={places} places={pins} selectedSlug={selectedSlug} onSelect={select} zones={zones} route={route} />
              )}
            </Suspense>
            {/* Pe ecran lat, lista ia înălțimea hărții și se derulează în ea */}
            <div className="flex min-h-0 flex-col gap-3 lg:h-0 lg:min-h-full">
              {selected && !route && <SelectedPlace place={selected} onClose={() => select(null)} onRoute={(to) => routeFrom(selected.slug, to)} />}
              <div className="flex min-h-0 flex-col overflow-hidden rounded-[28px] bg-surface">
                <p aria-live="polite" className="px-5 pt-4 pb-2 text-sm font-semibold text-muted">{plural(visible.length, 'loc', 'locuri')}</p>
                <ul ref={list} className="max-h-96 min-h-0 flex-1 overflow-y-auto px-2 pb-2 [scrollbar-color:var(--color-line-strong)_transparent] lg:max-h-none">
                  {visible.map((p) => {
                    const { label, icon: Icon } = CATEGORIES[p.category]
                    return (
                      <li key={p.slug}>
                        <button
                          type="button"
                          aria-pressed={p.slug === selectedSlug}
                          onClick={() => select(p.slug)}
                          className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-subtle focus-visible:-outline-offset-3 aria-pressed:bg-subtle"
                        >
                          <Icon aria-hidden className="size-5 shrink-0" style={{ color: tint(p.category) }} />
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{p.name}</span>
                            <span className="block text-sm text-muted">{label}</span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                  {visible.length === 0 && (
                    <li className="p-4 text-muted">Niciun loc găsit. Schimbă căutarea sau alege „Toate”.</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
          {crowd && live.data && <CrowdZones live={live.data} />}
        </>
      )}
    </section>
  )
}

function QuickButton({ active, icon: Icon, onClick, children }: { active: boolean; icon: typeof Users; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'flex min-h-14 items-center justify-center gap-x-2.5 gap-y-1.5 rounded-[22px] px-2 py-3 font-display font-semibold tracking-tight transition-colors max-sm:flex-col max-sm:text-[13px] sm:text-base',
        active ? 'bg-primary text-on-primary' : 'bg-surface text-ink hover:bg-subtle',
      )}
    >
      <Icon aria-hidden className="size-5" /> {children}
    </button>
  )
}

function Filter(props: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      onClick={props.onClick}
      className={cn(
        'flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors',
        props.active ? 'bg-primary text-on-primary' : 'bg-surface text-ink hover:bg-subtle',
      )}
    >
      {props.children}
    </button>
  )
}

function Segment(props: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      onClick={props.onClick}
      className={cn(
        'min-h-10 flex-1 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors',
        props.active ? 'bg-ink text-canvas' : 'text-muted hover:text-ink',
      )}
    >
      {props.children}
    </button>
  )
}

function SelectedPlace({ place, onClose, onRoute }: { place: Place; onClose: () => void; onRoute: (to: PlaceCategory) => void }) {
  const { label, color, ink, icon: Icon } = CATEGORIES[place.category]
  return (
    <div className="rounded-[28px] bg-subtle p-5">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: color, color: ink }}>
          <Icon className="size-5" strokeWidth={2.5} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">{label}</p>
          <h2 className="font-display text-xl leading-tight font-bold tracking-tight">{place.name}</h2>
        </div>
        <button type="button" aria-label="Arată toate locurile" onClick={onClose} className="-mt-1 -mr-1 grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-white/10 hover:text-ink">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {place.description && <p className="mt-3 text-[15px] leading-relaxed">{place.description}</p>}
      {place.open_hours && <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted"><Clock aria-hidden className="size-4" /> {place.open_hours}</p>}
      <p className="mt-4 text-sm font-semibold">Ești aici? Vezi drumul până la</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {place.category !== 'water' && <Button variant="secondary" size="sm" onClick={() => onRoute('water')}>Cea mai apropiată apă</Button>}
        {place.category !== 'medical' && <Button variant="secondary" size="sm" onClick={() => onRoute('medical')}>Prim ajutor</Button>}
      </div>
      {place.location_slug && (
        <Link to={`/locatie/${place.location_slug}`} className="link mt-4 inline-block text-sm">
          Vezi zona și evenimentele ei
        </Link>
      )}
    </div>
  )
}

// Owner: Onete. Task: docs/team/onete.md
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Droplets, HeartPulse, ShoppingBasket, Users } from 'lucide-react'
import { getLive, getMyLocation, getPlaces, getZones } from '../../api/client'
import type { Place, PlaceCategory } from '../../api/types'
import { CrowdLegend, CrowdZones } from '../../components/festival/CrowdInfo'
import { useLive } from '../../components/festival/useLive'
import { CATEGORIES, GROUPS } from '../../components/places/categories'
import { levelsKey, withLive } from '../../components/places/crowdRoute'
import { nearestRoute, routeBetween, type Spot } from '../../components/places/route'
import RoutePanel from '../../components/places/RoutePanel'
import StandFinder from '../../components/places/StandFinder'
import StandNote from '../../components/places/StandNote'
import { getStands, useStandOptions } from '../../components/places/stands'
import { useActiveInView } from '../../components/places/useActiveInView'
import { hasSite, liveOf, loadSite, placesOf, planZones, SITE_NAMES } from '../../components/places/map3d/sites'
import { chosenPlanet } from '../../components/hud/people'
import { useLoad } from '../../components/places/useLoad'
import { matches, plural } from '../../components/places/utils'
import { Button, cn, ErrorState, Input, PageHeader, PageSpinner } from '../../components/ui'
import { useAuth } from '../../state/AuthContext'

const FestivalMap = lazy(() => import('../../components/places/FestivalMap'))
const PlacesMap = lazy(() => import('../../components/places/PlacesMap'))
const Explorer = lazy(() => import('../../components/places/map3d/Explorer'))
const NO_PLACES: Place[] = []
/** Categoriile până la care arătăm drumul cel mai scurt. */
const GOALS: PlaceCategory[] = ['water', 'medical']
/** Zona de aglomerație → locul de pe hartă în jurul căruia e, când nu are același nume. */
const ZONE_PLACE: Record<string, string> = { 'intrarea-nord': 'poarta-vest', 'fata-scenei': 'scena-dunelor', faleza: 'faleza-valurilor', camping: 'camping-pescarusul', 'curtea-cu-nuci': 'curtea-cu-nuci', 'scena-plajei': 'scena-plajei' }

export default function MapPage() {
  const [params, setParams] = useSearchParams()
  // `place` e parametrul din task, `loc` e cel folosit de asistent
  const placeSlug = params.get('place') ?? params.get('loc') ?? undefined
  // harta se deschide pe planeta din link sau pe cea aleasă în aplicație; linkurile către un loc sunt ale NIBIRU
  const [planet, setPlanet] = useState(() => {
    const wanted = params.get('planeta') ?? (placeSlug || params.has('produs') || params.get('de') || params.get('spre') ? 'valuri' : chosenPlanet())
    return hasSite(wanted) ? wanted : 'valuri'
  })
  // un link fără planetă către un stand sau un loc (de exemplu de la Helios), apăsat cât e deschisă altă hartă
  // (se verifică doar când se schimbă adresa: la alegerea altei hărți, planeta se schimbă puțin înaintea ei)
  const [address, setAddress] = useState(params.toString())
  if (address !== params.toString()) {
    setAddress(params.toString())
    if (!params.has('planeta') && (placeSlug || params.has('produs'))) setPlanet('valuri')
  }
  const own = hasSite(planet)
  const go = (next: Record<string, string>, on = planet) => setParams(hasSite(on) ? { ...next, planeta: on } : next, { replace: true })
  const choosePlanet = (slug: string) => {
    setPlanet(slug)
    setCategory(null)
    setGroupId(null)
    setQuery('')
    go({}, slug)
  }
  // /harta?spre=water&de=scena-plajei: ruta de la un loc până la cel mai apropiat punct de apă
  const fromSlug = params.get('de')
  // /harta?produs=shaorma&de=scena-plajei: unde merită să cumperi acum; gol = încă alege produsul
  // doar la NIBIRU: pentru celelalte festivaluri nu avem standurile
  const productSlug = own ? null : params.get('produs')
  const buying = productSlug !== null
  const [category, setCategory] = useState<PlaceCategory | null>(() => GOALS.find((g) => g === params.get('spre')) ?? null)
  const [groupId, setGroupId] = useState<string | null>(null)
  const [crowd, setCrowd] = useState(false)
  // harta 3D, planul cu rute sau harta reală, pentru drumul până acolo
  const [view, setView] = useState<'3d' | 'plan' | 'real'>('3d')
  const row = useActiveInView<HTMLDivElement>(planet, view)
  const [no3d, setNo3d] = useState(false)
  // un link către un loc sau o rută (asistent, prieteni) se vede pe plan, lângă lista de locuri
  if (view === '3d' && (placeSlug || fromSlug || buying || params.get('spre'))) setView('plan')
  const [short, setShort] = useState(false)
  const [query, setQuery] = useState('')
  const { data, error, loading, reload } = useLoad(own ? `places-${planet}` : 'places', async () => {
    const site = await loadSite(planet)
    return { places: site ? (placesOf(site) as Place[]) : await getPlaces(), site }
  })
  const places = data?.places ?? NO_PLACES
  const site = data?.site
  const goal = GOALS.find((g) => g === category)
  // O categorie aleasă din butoanele mari sau din link își deschide singură grupa
  const group = GROUPS.find((g) => (category ? g.categories.includes(category) : g.id === groupId))

  // /harta?spre=scena-plajei: drumul până la zona unui prieten, din locul meu (dacă mi-l împart) sau dintr-unul ales
  const zoneSlug = goal || own ? null : params.get('spre')
  // ruta ocolește mulțimea, deci are nevoie de aglomerație și când cercurile nu se văd
  const needsCrowd = crowd || !!fromSlug || !!zoneSlug || !!productSlug || !!placeSlug
  const source = useLive(getLive, 5, needsCrowd)
  // celelalte festivaluri au zonele lor, cu nivelurile simulate împrumutate
  const live = { ...source, data: useMemo(() => (source.data && own ? { ...source.data, alerts: [], zones: site ? liveOf(site, source.data.zones) : [] } : source.data), [source.data, own, site]) }
  const festivalAreas = useLoad(needsCrowd ? 'zone-plan' : null, () => getZones())
  const areas = { data: useMemo(() => (own ? site && planZones(site) : festivalAreas.data), [own, site, festivalAreas.data]) }
  const key = levelsKey(live.data?.zones)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const routeZones = useMemo(() => withLive(areas.data, live.data?.zones), [areas.data, key])
  const zoneTrip = useLoad(zoneSlug && `zona-${zoneSlug}`, async () => {
    const [list, me] = await Promise.all([getZones(), getMyLocation().catch(() => null)]) // fără cont nu avem locul
    const spots: Spot[] = list.map((z) => ({ slug: z.slug, name: z.name, map_xy: [z.x, z.y] }))
    return { to: spots.find((z) => z.slug === zoneSlug), me: spots.find((z) => z.slug === me?.place?.zone) }
  })
  const toZone = zoneTrip.data?.to
  const fromMe = !fromSlug && !!zoneTrip.data?.me

  // Standurile: produsul cerut sau, pe fișa unui stand, ce vinde el. Fără loc de plecare, fișa socotește că ești chiar acolo
  const { user } = useAuth()
  const queues = useLive(getStands, 10, view !== '3d' && !own)
  const stands = own ? undefined : queues.data
  const products = useMemo(() => stands?.products.filter((p) => !p.adults_only || !user?.is_minor) ?? [], [stands, user])
  const opened = stands?.stands.find((s) => s.slug === placeSlug)
  const product = products.find((p) => p.slug === (buying ? productSlug : opened?.products[0]))
  const myZone = useLoad(buying && !fromSlug ? 'locul-meu' : null, () => getMyLocation().catch(() => null))
  const start = useMemo((): Spot | undefined => {
    const me = buying ? areas.data?.find((z) => z.slug === myZone.data?.place?.zone) : undefined
    return places.find((p) => p.slug === (fromSlug ?? (buying ? null : placeSlug))) ?? (me && { slug: me.slug, name: me.name, map_xy: [me.x, me.y] })
  }, [places, fromSlug, placeSlug, buying, areas.data, myZone.data])
  const { options: offers, best } = useStandOptions(stands, product?.slug, start, routeZones)
  const chosen = offers.find((o) => o.stand.slug === placeSlug) ?? (buying ? best : undefined)
  const chosenSlug = chosen?.stand.slug

  const route = useMemo(() => {
    // la prim ajutor contează doar minutele
    const options = { zones: routeZones, site, mode: short ? 'short' as const : goal === 'medical' ? 'fast' as const : 'calm' as const }
    const from = places.find((p) => p.slug === fromSlug)
    const stand = buying && places.find((p) => p.slug === chosenSlug)
    if (buying) return start && stand ? routeBetween(start, stand, options) : undefined
    if (toZone) {
      const start = from ?? zoneTrip.data?.me
      return start && routeBetween(start, toZone, options)
    }
    return from && goal && from.category !== goal ? nearestRoute(from, places.filter((p) => p.category === goal), options) : undefined
  }, [places, site, fromSlug, goal, toZone, zoneTrip.data, routeZones, short, buying, start, chosenSlug])
  const selectedSlug = toZone ? undefined : buying ? chosenSlug : (route?.to.slug ?? placeSlug)
  const selected = places.find((p) => p.slug === selectedSlug)
  const list = useRef<HTMLUListElement>(null)

  const sellers = buying && product ? offers.map((o) => o.stand.slug).sort().join() : ''
  const visible = useMemo(
    () =>
      sellers ? places.filter((p) => sellers.split(',').includes(p.slug)) : places.filter(
        (p) =>
          p.slug === selectedSlug ||
          ((category ? p.category === category : !group || group.categories.includes(p.category)) &&
            matches(`${p.name} ${CATEGORIES[p.category].label} ${p.description ?? ''}`, query)),
      ),
    [places, category, group, query, selectedSlug, sellers],
  )

  // Cu aglomerația pornită, toți pinii ar acoperi zonele: rămân doar cei ceruți (categorie, căutare, loc ales).
  // Pe drumul către un prieten nu e nevoie de niciunul
  // live dă nivelul, iar locul zonei pe plan și pe harta reală vine din zones.json și din reperul ei
  // fără butonul de aglomerație se văd doar zonele care au schimbat drumul
  const avoided = useMemo(() => route && [...route.avoided, ...route.crossed].map((z) => z.name), [route])
  const zones = useMemo(() => (crowd || avoided?.length ? live.data?.zones.filter((z) => crowd || avoided?.includes(z.name)).map((z) => {
    const { x, y, size } = areas.data?.find((a) => a.slug === z.slug) ?? {}
    const place = places.find((p) => p.slug === (ZONE_PLACE[z.slug] ?? z.slug))
    return { ...z, x, y, size, ...(place && { lat: place.lat, lng: place.lng }) }
  }) : undefined), [crowd, live.data, areas.data, places, avoided])
  const pins = useMemo(
    () => (toZone ? NO_PLACES : crowd && !group && !query && !sellers ? visible.filter((p) => p.slug === selectedSlug) : visible),
    [toZone, crowd, group, query, sellers, visible, selectedSlug],
  )

  const broken3d = useCallback(() => { setNo3d(true); setView('plan') }, [])
  // Cât alegi dintre standuri, un loc apăsat rămâne în căutarea pornită
  const select = (slug: string | null) =>
    buying && slug && sellers.split(',').includes(slug) ? buy({ place: slug }) : go(slug ? { place: slug } : {})

  /** Căutarea unui produs: ce nu schimbi rămâne din adresă. */
  const buy = (next: { produs?: string; de?: string; place?: string }) => {
    setCategory(null)
    setGroupId(null)
    setQuery('')
    setView('plan')
    const all = { produs: productSlug ?? '', de: fromSlug ?? '', place: placeSlug ?? '', ...next }
    go(Object.fromEntries(Object.entries(all).filter(([k, v]) => v || k === 'produs')))
  }

  /** Ruta se vede doar pe harta festivalului: cea reală nu știe aleile noastre. */
  const routeFrom = (slug: string, to: string) => {
    setCategory(GOALS.find((g) => g === to) ?? null)
    setQuery('')
    setView('plan')
    go(slug ? { spre: to, de: slug } : toZone ? { spre: to } : {})
  }

  /** Butoanele mari: arată doar categoria asta, pe toată harta. A doua apăsare revine la toate locurile. */
  const show = (id: PlaceCategory) => {
    if (view === '3d') setView('plan')
    // Cu ruta pornită, trecerea de la apă la prim ajutor păstrează locul de plecare
    if (route && !fromMe && category !== id) return routeFrom(route.from.slug, id)
    pick(null, category === id && view !== '3d' ? null : id)
    setQuery('')
  }

  const pick = (nextGroup: string | null, nextCategory: PlaceCategory | null) => {
    setGroupId(nextGroup)
    setCategory(nextCategory)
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
    <section className="mx-auto max-w-7xl p-4 sm:p-6">
      <PageHeader eyebrow="Festival" title={site?.title ?? 'Harta stațiunii'} description="Festivalul în 3D, plus apă, prim ajutor și drumul până la ele." />

      <div className={cn('mt-4 grid gap-2 sm:gap-3', own ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4')}>
        {!own && <QuickButton active={buying} icon={ShoppingBasket} onClick={() => (buying ? select(null) : buy({ place: '', de: '' }))}>Cumpăr ceva</QuickButton>}
        <QuickButton active={category === 'water' && view !== '3d'} icon={Droplets} onClick={() => show('water')}>Unde e apă</QuickButton>
        <QuickButton active={category === 'medical' && view !== '3d'} icon={HeartPulse} onClick={() => show('medical')}>Prim ajutor</QuickButton>
        <QuickButton active={crowd && view !== '3d'} icon={Users} onClick={() => { setCrowd(view === '3d' || !crowd); if (view === '3d') setView('plan') }}>Aglomerație</QuickButton>
      </div>

      <div role="group" aria-label="Felul hărții" className="mt-4 flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 max-sm:[scrollbar-width:none]">
        {!no3d && <Filter active={view === '3d'} onClick={() => { pick(null, null); setQuery(''); setView('3d') }}>Harta 3D</Filter>}
        <Filter active={view === 'plan'} onClick={() => setView('plan')}>Plan și rute</Filter>
        <Filter active={view === 'real'} onClick={() => { setView('real'); if (route) select(null) }}>Harta reală</Filter>
      </div>
      {no3d && <p role="status" className="mt-3 text-sm text-muted">Dispozitivul tău nu poate desena harta 3D, așa că vezi planul.</p>}

      {view === '3d' && (
        <Suspense fallback={<div className="mt-3 h-[70dvh]"><PageSpinner label="Se încarcă harta…" /></div>}>
          <Explorer planet={planet} onPlanet={choosePlanet} onBroken={broken3d} rounded className="mt-3 h-[70dvh] min-h-[28rem]" />
        </Suspense>
      )}

      {view !== '3d' && <>
      <div ref={row} role="group" aria-label="Festivalul" className="mt-3 flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 max-sm:[scrollbar-width:none] sm:flex-wrap">
        {SITE_NAMES.map(([slug, name]) => <Filter key={slug} active={planet === slug || (slug === 'valuri' && !own)} onClick={() => choosePlanet(slug)}>{name}</Filter>)}
      </div>
      {buying && data && stands && (
        <StandFinder
          products={products} product={product} places={places} from={fromSlug ?? ''} fromMe={fromSlug ? undefined : start?.name}
          options={offers} best={best} chosen={chosen} route={route} short={short} onShort={setShort}
          onProduct={(slug) => buy({ produs: slug, place: '' })} onFrom={(slug) => buy({ de: slug, place: '' })} onPick={(slug) => buy({ place: slug })} onClose={() => select(null)}
        />
      )}
      {buying && !stands && queues.error !== undefined && <ErrorState className="mt-4" error={queues.error} onRetry={queues.reload} />}
      {goal && data && <RoutePanel goal={goal} places={places} from={route?.from.slug ?? ''} route={route} short={short} onShort={setShort} onFrom={(slug) => routeFrom(slug, goal)} />}
      {toZone && data && (
        <RoutePanel goal={toZone} places={places} from={fromMe ? '' : (route?.from.slug ?? '')} fromMe={fromMe} route={route} short={short} onShort={setShort} onFrom={(slug) => routeFrom(slug, toZone.slug)} onClose={() => select(null)} />
      )}
      {zoneSlug && zoneTrip.error !== undefined && <ErrorState className="mt-4" error={zoneTrip.error} onRetry={zoneTrip.reload} />}
      {zoneTrip.data && !toZone && (
        <p role="alert" className="mt-4 rounded-2xl bg-warning-soft p-3 text-warning">Zona căutată nu este pe hartă.</p>
      )}

      {crowd && live.data && <CrowdLegend live={live.data} />}
      {crowd && !live.data && live.error !== undefined && <ErrorState className="mt-4" error={live.error} onRetry={live.reload} />}

      <div className="mt-4 flex flex-col gap-3">
        <div className="max-w-md">
          <Input
            label="Caută pe hartă"
            hideLabel
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              select(null)
            }}
            placeholder={site?.hint ?? 'Caută un loc, de exemplu KFC'}
          />
        </div>
        <div role="group" aria-label="Categorii" className="flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 max-sm:[scrollbar-width:none] sm:flex-wrap">
          <Filter active={!group} onClick={() => pick(null, null)}>Toate</Filter>
          {GROUPS.map((g) => (
            <Filter key={g.id} active={group === g} onClick={() => pick(group === g ? null : g.id, null)}>
              <Dots group={g} /> {g.label}
            </Filter>
          ))}
        </div>
        {group && group.categories.length > 1 && (
          <div role="group" aria-label={group.label} className="flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 max-sm:[scrollbar-width:none] sm:flex-wrap">
            {group.categories.map((id) => {
              const { label, color, icon: Icon } = CATEGORIES[id]
              return (
                <Filter key={id} active={category === id} onClick={() => pick(group.id, category === id ? null : id)}>
                  <Icon aria-hidden className="size-4" style={category === id ? undefined : { color }} /> {label}
                </Filter>
              )
            })}
          </div>
        )}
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
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p aria-live="polite" className="text-sm text-muted">{plural(visible.length, 'loc', 'locuri')}</p>
          </div>
          <div className="mt-2 grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <Suspense fallback={<div className="aspect-[1000/640]"><PageSpinner label="Se încarcă harta…" /></div>}>
              {view === 'real' ? (
                <div className="h-[55vh] overflow-hidden rounded-3xl border border-line lg:h-[70vh]">
                  <PlacesMap places={pins} selectedSlug={selectedSlug} onSelect={select} zones={zones} />
                </div>
              ) : (
                <FestivalMap places={pins} filtered={!!group || !!query || !!route || !!sellers} queues={sellers ? offers.map((o) => o.stand) : undefined} selectedSlug={selectedSlug} onSelect={select} zones={zones} route={route} site={site} />
              )}
            </Suspense>
            {/* Pe ecran lat, lista ia înălțimea hărții și se derulează în ea */}
            <div className="flex min-h-0 flex-col gap-3 lg:h-0 lg:min-h-full">
              {selected && !route && !buying && (
                <SelectedPlace place={selected} onClose={() => select(null)} onRoute={(to) => routeFrom(selected.slug, to)}>
                  {chosen && product && <StandNote product={product} chosen={chosen} options={offers} onPick={(slug) => buy({ produs: product.slug, de: selected.slug, place: slug })} />}
                </SelectedPlace>
              )}
              <ul ref={list} className="max-h-96 min-h-0 flex-1 overflow-y-auto [scrollbar-color:var(--color-line-strong)_transparent] rounded-3xl border border-line bg-surface lg:max-h-none">
                {visible.map((p) => {
                  const { label, color, icon: Icon } = CATEGORIES[p.category]
                  return (
                    <li key={p.slug} className="border-b border-line last:border-b-0">
                      <button
                        type="button"
                        aria-pressed={p.slug === selectedSlug}
                        onClick={() => select(p.slug)}
                        className="flex w-full items-center gap-3 p-3 text-left hover:bg-surface focus-visible:-outline-offset-3 aria-pressed:bg-subtle"
                      >
                        <Icon aria-hidden className="size-5 shrink-0" style={{ color }} />
                        <span>
                          <span className="block font-medium">{p.name}</span>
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
          {crowd && live.data && <CrowdZones live={live.data} />}
        </>
      )}
      </>}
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
        'flex min-h-14 items-center justify-center gap-x-3 gap-y-1 rounded-3xl px-1 py-3 font-bold ring-1 ring-inset max-sm:flex-col max-sm:text-sm sm:text-lg',
        active ? 'bg-primary text-on-primary ring-primary' : 'bg-surface ring-line-strong hover:bg-subtle',
      )}
    >
      <Icon aria-hidden className="size-6" /> {children}
    </button>
  )
}

/** Culorile pinilor din grupă, ca legendă. */
function Dots({ group }: { group: (typeof GROUPS)[number] }) {
  const colors = [...new Set(group.categories.map((c) => CATEGORIES[c].color))]
  return (
    <span aria-hidden className="flex -space-x-1">
      {colors.map((c) => <span key={c} className="size-3 rounded-full ring-1 ring-white" style={{ background: c }} />)}
    </span>
  )
}

function Filter(props: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      onClick={props.onClick}
      className={cn(
        'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 ring-inset',
        props.active ? 'bg-primary text-on-primary ring-primary' : 'bg-surface ring-line-strong hover:bg-subtle',
      )}
    >
      {props.children}
    </button>
  )
}

function SelectedPlace({ place, onClose, onRoute, children }: { place: Place; onClose: () => void; onRoute: (to: PlaceCategory) => void; children?: React.ReactNode }) {
  return (
    <div className="rounded-3xl bg-surface p-5 ring-1 ring-line ring-inset">
      <h2 className="text-lg font-bold">{place.name}</h2>
      {place.description && <p className="mt-1">{place.description}</p>}
      {place.open_hours && <p className="mt-1 text-sm text-muted">Program: {place.open_hours}</p>}
      {children}
      <p className="mt-4 text-sm font-semibold">Ești aici? Vezi drumul până la</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {place.category !== 'water' && <Button variant="secondary" size="sm" onClick={() => onRoute('water')}>Cea mai apropiată apă</Button>}
        {place.category !== 'medical' && <Button variant="secondary" size="sm" onClick={() => onRoute('medical')}>Prim ajutor</Button>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {place.location_slug && (
          <Link to={`/locatie/${place.location_slug}`} className="link">
            Vezi zona și evenimentele ei
          </Link>
        )}
        <Button variant="ghost" size="sm" onClick={onClose}>Arată toate locurile</Button>
      </div>
    </div>
  )
}

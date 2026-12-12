// Owner: Onete. Task: docs/team/onete.md
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { getPlaces } from '../../api/client'
import type { Place, PlaceCategory } from '../../api/types'
import { CATEGORIES, CATEGORY_IDS } from '../../components/places/categories'
import { LoadError, Loading } from '../../components/places/Status'
import { useLoad } from '../../components/places/useLoad'
import { matches, plural } from '../../components/places/utils'

const PlacesMap = lazy(() => import('../../components/places/PlacesMap'))
const NO_PLACES: Place[] = []

export default function MapPage() {
  const [params, setParams] = useSearchParams()
  // `place` e parametrul din task, `loc` e cel folosit de asistent
  const selectedSlug = params.get('place') ?? params.get('loc') ?? undefined
  const [category, setCategory] = useState<PlaceCategory | null>(null)
  const [query, setQuery] = useState('')
  const { data, error, loading, reload } = useLoad('places', () => getPlaces())
  const places = data ?? NO_PLACES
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

  const select = (slug: string | null) => setParams(slug ? { place: slug } : {}, { replace: true })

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
      <h1 className="text-2xl font-bold">Harta stațiunii</h1>

      <div className="mt-4 flex flex-col gap-3">
        <label className="relative block max-w-md">
          <span className="sr-only">Caută pe hartă</span>
          <Search aria-hidden className="absolute top-3 left-3 size-5 text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              select(null)
            }}
            placeholder="Caută un loc, de exemplu plăcinte"
            className="w-full rounded-lg border border-slate-400 bg-white py-2.5 pr-3 pl-10 text-slate-900"
          />
        </label>
        <div role="group" aria-label="Categorii" className="flex flex-wrap gap-2">
          <Filter active={!category} color="#0f172a" onClick={() => { setCategory(null); select(null) }}>Toate</Filter>
          {CATEGORY_IDS.map((id) => {
            const { label, color, icon: Icon } = CATEGORIES[id]
            return (
              <Filter
                key={id}
                active={category === id}
                color={color}
                onClick={() => {
                  setCategory(category === id ? null : id)
                  select(null)
                }}
              >
                <Icon aria-hidden className="size-4" /> {label}
              </Filter>
            )
          })}
        </div>
      </div>

      {error !== undefined && <LoadError error={error} onRetry={reload} />}
      {loading && <Loading label="Se încarcă harta…" />}
      {data && (
        <>
          {selectedSlug && !selected && (
            <p role="alert" className="mt-4 rounded-lg bg-amber-100 p-3 text-amber-950">
              Locul căutat nu este pe hartă. Alege unul din listă.
            </p>
          )}
          <p aria-live="polite" className="mt-4 text-sm text-slate-600">{plural(visible.length, 'loc', 'locuri')}</p>
          <div className="mt-2 grid gap-4 lg:h-[70vh] lg:grid-cols-[1fr_22rem]">
            <div className="h-[55vh] overflow-hidden rounded-xl border border-slate-300 lg:h-full">
              <Suspense fallback={<Loading label="Se încarcă harta…" />}>
                <PlacesMap places={visible} selectedSlug={selectedSlug} onSelect={select} />
              </Suspense>
            </div>
            <div className="flex min-h-0 flex-col gap-3">
              {selected && <SelectedPlace place={selected} onClose={() => select(null)} />}
              <ul ref={list} className="max-h-96 min-h-0 flex-1 overflow-y-auto rounded-xl border border-slate-300 lg:max-h-none">
                {visible.map((p) => {
                  const { label, color, icon: Icon } = CATEGORIES[p.category]
                  return (
                    <li key={p.slug} className="border-b border-slate-200 last:border-b-0">
                      <button
                        type="button"
                        aria-pressed={p.slug === selectedSlug}
                        onClick={() => select(p.slug)}
                        className="flex w-full items-center gap-3 p-3 text-left hover:bg-slate-100 aria-pressed:bg-sky-100"
                      >
                        <Icon aria-hidden className="size-5 shrink-0" style={{ color }} />
                        <span>
                          <span className="block font-medium">{p.name}</span>
                          <span className="block text-sm text-slate-600">{label}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
                {visible.length === 0 && (
                  <li className="p-4 text-slate-600">Niciun loc găsit. Schimbă căutarea sau alege „Toate”.</li>
                )}
              </ul>
            </div>
          </div>
        </>
      )}
    </section>
  )
}

function Filter(props: { active: boolean; color: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      onClick={props.onClick}
      style={props.active ? { background: props.color, borderColor: props.color } : undefined}
      className="flex min-h-10 items-center gap-1.5 rounded-full border border-slate-400 px-3.5 text-sm font-medium aria-pressed:text-white"
    >
      {props.children}
    </button>
  )
}

function SelectedPlace({ place, onClose }: { place: Place; onClose: () => void }) {
  return (
    <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 text-slate-900">
      <h2 className="text-lg font-bold">{place.name}</h2>
      {place.description && <p className="mt-1">{place.description}</p>}
      {place.open_hours && <p className="mt-1 text-sm text-slate-600">Program: {place.open_hours}</p>}
      <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
        {place.location_slug && (
          <Link to={`/locatie/${place.location_slug}`} className="text-sky-800 underline">
            Vezi zona și evenimentele ei
          </Link>
        )}
        <button type="button" onClick={onClose} className="underline">Arată toate locurile</button>
      </div>
    </div>
  )
}

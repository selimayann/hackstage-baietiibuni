// Owner: Onete. Task: docs/team/onete.md
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getPlaces } from '../../api/client'
import type { Place, PlaceCategory } from '../../api/types'
import { CATEGORIES, CATEGORY_IDS } from '../../components/places/categories'
import { useLoad } from '../../components/places/useLoad'
import { matches, plural } from '../../components/places/utils'
import { Button, cn, ErrorState, Input, PageSpinner } from '../../components/ui'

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
            placeholder="Caută un loc, de exemplu plăcinte"
          />
        </div>
        <div role="group" aria-label="Categorii" className="flex flex-wrap gap-2">
          <Filter active={!category} onClick={() => { setCategory(null); select(null) }}>Toate</Filter>
          {CATEGORY_IDS.map((id) => {
            const { label, color, icon: Icon } = CATEGORIES[id]
            return (
              <Filter
                key={id}
                active={category === id}
                onClick={() => {
                  setCategory(category === id ? null : id)
                  select(null)
                }}
              >
                <Icon aria-hidden className="size-4" style={category === id ? undefined : { color }} /> {label}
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
          <p aria-live="polite" className="mt-4 text-sm text-muted">{plural(visible.length, 'loc', 'locuri')}</p>
          <div className="mt-2 grid gap-4 lg:h-[70vh] lg:grid-cols-[1fr_22rem]">
            <div className="h-[55vh] overflow-hidden rounded-3xl border border-line lg:h-full">
              <Suspense fallback={<PageSpinner label="Se încarcă harta…" />}>
                <PlacesMap places={visible} selectedSlug={selectedSlug} onSelect={select} />
              </Suspense>
            </div>
            <div className="flex min-h-0 flex-col gap-3">
              {selected && <SelectedPlace place={selected} onClose={() => select(null)} />}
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
        </>
      )}
    </section>
  )
}

function Filter(props: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      onClick={props.onClick}
      className={cn(
        'flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 ring-inset',
        props.active ? 'bg-primary text-on-primary ring-primary' : 'bg-surface ring-line-strong hover:bg-subtle',
      )}
    >
      {props.children}
    </button>
  )
}

function SelectedPlace({ place, onClose }: { place: Place; onClose: () => void }) {
  return (
    <div className="rounded-3xl bg-surface p-5 ring-1 ring-line ring-inset">
      <h2 className="text-lg font-bold">{place.name}</h2>
      {place.description && <p className="mt-1">{place.description}</p>}
      {place.open_hours && <p className="mt-1 text-sm text-muted">Program: {place.open_hours}</p>}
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

// Owner: Onete. Task: docs/team/onete.md
import { lazy, Suspense } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, getLocation, getLocations, getPlaces, getZones } from '../../api/client'
import type { Location } from '../../api/types'
import { useLoad } from '../../components/places/useLoad'
import { formatDateTime } from '../../components/places/utils'
import { Button, cn, ErrorState, PageHeader, PageSpinner, Price } from '../../components/ui'

const ZoneMap = lazy(() => import('../../components/places/ZoneMap'))
const PlacesMap = lazy(() => import('../../components/places/PlacesMap'))

/** Ce se poate rezerva în fiecare locație, pe pagina de cazare. */
const BOOKING: Record<string, { to: string; label: string }> = {
  'camping-pescarusul': { to: '/cazare', label: 'Rezervă camping' },
  'curtea-cu-nuci': { to: '/cazare?tip=mese', label: 'Rezervă o masă' },
  'terenuri-padel': { to: '/cazare?tip=padel', label: 'Rezervă un teren' },
}

export default function LocationPage() {
  const { slug = '' } = useParams()
  const { data, error, loading, reload } = useLoad(slug, async () => {
    const [location, all, places] = await Promise.all([getLocation(slug), getLocations(), getPlaces()])
    // Locațiile din alte orașe au câmpul `planet` (locations.json) și harta pe zone a planetei lor
    const { planet } = location as Location & { planet?: string }
    return {
      location,
      zones: planet ? await getZones(planet) : undefined,
      children: all.filter((l) => location.children.includes(l.slug)),
      parent: all.find((l) => l.children.includes(slug)),
      places: places.filter((p) => p.location_slug === slug),
    }
  })

  if (error instanceof ApiError && error.status === 404) {
    return (
      <section className="mx-auto max-w-5xl p-6">
        <PageHeader title="Locația nu există" />
        <Link to="/harta" className="link mt-3 inline-block">Caută pe hartă</Link>
      </section>
    )
  }
  if (error !== undefined) return <section className="mx-auto max-w-5xl p-6"><ErrorState error={error} onRetry={reload} /></section>
  if (loading || !data) return <section className="mx-auto max-w-5xl p-6"><PageSpinner label="Se încarcă locația…" /></section>

  const { location, zones, children, parent, places } = data
  const booking = BOOKING[slug]

  return (
    <article className="mx-auto max-w-5xl p-4 sm:p-6">
      {parent && (
        <p className="mb-1 text-sm">
          Parte din <Link to={`/locatie/${parent.slug}`} className="link">{parent.name}</Link>
        </p>
      )}
      <PageHeader eyebrow="Locație" title={location.name} />
      <div className={cn('mt-4 grid gap-6', !zones && 'md:grid-cols-2')}>
        <div className="max-w-2xl">
          <p className="text-lg leading-relaxed">{location.description}</p>
          {booking && (
            <Button to={booking.to} size="lg" className="mt-5">{booking.label}</Button>
          )}
        </div>
        <div className="min-w-0 max-w-4xl">
          {zones ? (
            <Suspense fallback={<PageSpinner label="Se încarcă harta…" />}>
              <ZoneMap zones={zones} label={`Zonele: ${location.name}`} />
            </Suspense>
          ) : (
            <>
              <div className="h-72 overflow-hidden rounded-3xl border border-line">
                <Suspense fallback={<PageSpinner label="Se încarcă harta…" />}>
                  <PlacesMap key={slug} places={places} />
                </Suspense>
              </div>
              <Link to={`/harta?place=${slug}`} className="link mt-2 inline-block text-sm">
                Deschide pe harta mare
              </Link>
            </>
          )}
        </div>
      </div>

      {children.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-bold">Aici găsești și</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {children.map((c) => (
              <li key={c.slug}>
                <Link to={`/locatie/${c.slug}`} className="block h-full rounded-3xl bg-surface p-5 ring-1 ring-line ring-inset hover:ring-line-strong">
                  <span className="font-semibold">{c.name}</span>
                  <span className="mt-1 block text-sm text-muted">{c.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-xl font-bold">Evenimente aici</h2>
        {location.events.length === 0 ? (
          <p className="mt-2 text-muted">
            Niciun eveniment programat. <Link to="/evenimente" className="link">Vezi toate evenimentele</Link>
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-3xl bg-surface ring-1 ring-line ring-inset">
            {location.events.map((e) => (
              <li key={e.slug}>
                <Link to={`/eveniment/${e.slug}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-5 hover:bg-surface focus-visible:-outline-offset-3">
                  <span>
                    <span className="block font-semibold">{e.title}</span>
                    <span className="block text-sm text-muted">{formatDateTime(e.starts_at)}</span>
                  </span>
                  <Price from amount={e.min_price} size="sm" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  )
}

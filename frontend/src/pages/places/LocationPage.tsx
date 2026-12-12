// Owner: Onete. Task: docs/team/onete.md
import { lazy, Suspense } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, getLocation, getLocations, getPlaces } from '../../api/client'
import { LoadError, Loading } from '../../components/places/Status'
import { useLoad } from '../../components/places/useLoad'
import { formatDateTime, formatPrice } from '../../components/places/utils'

const PlacesMap = lazy(() => import('../../components/places/PlacesMap'))

/** Ce se poate rezerva în fiecare locație, pe pagina de cazare. */
const BOOKING: Record<string, { to: string; label: string }> = {
  'camping-pescarusul': { to: '/cazare', label: 'Rezervă camping' },
  'gradina-de-bere': { to: '/cazare?tip=mese', label: 'Rezervă o masă' },
  'terenuri-padel': { to: '/cazare?tip=padel', label: 'Rezervă un teren' },
}

export default function LocationPage() {
  const { slug = '' } = useParams()
  const { data, error, loading, reload } = useLoad(slug, async () => {
    const [location, all, places] = await Promise.all([getLocation(slug), getLocations(), getPlaces()])
    return {
      location,
      children: all.filter((l) => location.children.includes(l.slug)),
      parent: all.find((l) => l.children.includes(slug)),
      places: places.filter((p) => p.location_slug === slug),
    }
  })

  if (error instanceof ApiError && error.status === 404) {
    return (
      <section className="mx-auto max-w-5xl p-6">
        <h1 className="text-2xl font-bold">Locația nu există</h1>
        <Link to="/harta" className="mt-3 inline-block font-semibold text-sky-800 underline">Caută pe hartă</Link>
      </section>
    )
  }
  if (error !== undefined) return <section className="mx-auto max-w-5xl p-6"><LoadError error={error} onRetry={reload} /></section>
  if (loading || !data) return <section className="mx-auto max-w-5xl p-6"><Loading label="Se încarcă locația…" /></section>

  const { location, children, parent, places } = data
  const booking = BOOKING[slug]

  return (
    <article className="mx-auto max-w-5xl p-4 sm:p-6">
      {parent && (
        <p className="mb-1 text-sm">
          Parte din <Link to={`/locatie/${parent.slug}`} className="font-semibold text-sky-800 underline">{parent.name}</Link>
        </p>
      )}
      <h1 className="text-3xl font-bold">{location.name}</h1>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div>
          <p className="text-lg leading-relaxed">{location.description}</p>
          {booking && (
            <Link to={booking.to} className="mt-5 inline-block rounded-lg bg-sky-800 px-5 py-3 font-semibold text-white hover:bg-sky-900">
              {booking.label}
            </Link>
          )}
        </div>
        <div>
          <div className="h-72 overflow-hidden rounded-xl border border-slate-300">
            <Suspense fallback={<Loading label="Se încarcă harta…" />}>
              <PlacesMap key={slug} places={places} />
            </Suspense>
          </div>
          <Link to={`/harta?place=${slug}`} className="mt-2 inline-block text-sm font-semibold text-sky-800 underline">
            Deschide pe harta mare
          </Link>
        </div>
      </div>

      {children.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-bold">Aici găsești și</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {children.map((c) => (
              <li key={c.slug}>
                <Link to={`/locatie/${c.slug}`} className="block h-full rounded-xl border border-slate-300 p-4 hover:border-sky-800">
                  <span className="font-semibold">{c.name}</span>
                  <span className="mt-1 block text-sm text-slate-600">{c.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-xl font-bold">Evenimente aici</h2>
        {location.events.length === 0 ? (
          <p className="mt-2 text-slate-600">
            Niciun eveniment programat. <Link to="/evenimente" className="font-semibold text-sky-800 underline">Vezi toate evenimentele</Link>
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-300">
            {location.events.map((e) => (
              <li key={e.slug}>
                <Link to={`/eveniment/${e.slug}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4 hover:bg-slate-100">
                  <span>
                    <span className="block font-semibold">{e.title}</span>
                    <span className="block text-sm text-slate-600">{formatDateTime(e.starts_at)}</span>
                  </span>
                  <span className="text-sm">de la <strong>{formatPrice(e.min_price)}</strong>, cu comisioane</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  )
}

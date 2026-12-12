// Owner: Robert. Blocurile „Cum ajungi” și „Întrebări frecvente” de pe Acasă. Datele vin din API-ul lui Onete.
import { ArrowRight, Car, Map, Navigation, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useFaqAndLocations } from './useCatalog'

const FAQ_IDS = ['bilete-1', 'bilete-4', 'acces-1', 'acces-3']

export default function VisitInfo({ mainLocation }: { mainLocation?: string }) {
  const { data } = useFaqAndLocations()
  if (!data) return null
  const [faq, locations] = data
  const loc = locations.find((l) => l.slug === mainLocation) ?? locations[0]
  const transport = faq.filter((f) => f.category === 'transport')
  const top = FAQ_IDS.map((id) => faq.find((f) => f.id === id)).filter((f) => f !== undefined)

  return (
    <div className="mx-auto grid max-w-7xl gap-16 px-4 pt-28 lg:grid-cols-2">
      {loc && (
        <section aria-labelledby="cum-ajungi">
          <h2 id="cum-ajungi" className="text-5xl font-black uppercase leading-none tracking-tighter sm:text-6xl">Cum ajungi</h2>
          <dl className="mt-6 space-y-5">
            {transport.map((f) => (
              <div key={f.id}>
                <dt className="font-bold">{f.question}</dt>
                <dd className="mt-1 text-muted">{f.answer}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${loc.lat},${loc.lng}`} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-black uppercase tracking-wide text-on-primary hover:bg-primary-hover">
              <Navigation size={16} aria-hidden="true" /> Google Maps <span className="sr-only">(se deschide într-o filă nouă)</span>
            </a>
            <a href={`https://waze.com/ul?ll=${loc.lat},${loc.lng}&navigate=yes`} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-full border border-line-strong px-5 py-3 text-sm font-bold uppercase tracking-wide hover:bg-ink hover:text-canvas">
              <Car size={16} aria-hidden="true" /> Waze <span className="sr-only">(se deschide într-o filă nouă)</span>
            </a>
            <Link to="/harta" className="flex items-center gap-2 rounded-full border border-line-strong px-5 py-3 text-sm font-bold uppercase tracking-wide hover:bg-ink hover:text-canvas">
              <Map size={16} aria-hidden="true" /> Harta stațiunii
            </Link>
          </div>
        </section>
      )}

      {top.length > 0 && (
        <section aria-labelledby="faq-scurt">
          <h2 id="faq-scurt" className="text-5xl font-black uppercase leading-none tracking-tighter sm:text-6xl">Trebuie să știi</h2>
          <div className="mt-6 divide-y divide-line border-y border-line">
            {top.map((f) => (
              <details key={f.id} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold hover:text-price [&::-webkit-details-marker]:hidden">
                  {f.question}
                  <Plus size={20} aria-hidden="true" className="shrink-0 transition-transform duration-300 group-open:rotate-45" />
                </summary>
                <p className="pb-5 text-muted">{f.answer}</p>
              </details>
            ))}
          </div>
          <Link to="/intrebari-frecvente" className="mt-6 inline-flex items-center gap-1 border-b-2 border-primary pb-1 text-sm font-bold uppercase tracking-wide hover:text-price">
            Toate întrebările <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      )}
    </div>
  )
}

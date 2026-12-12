// Owner: Onete. Task: docs/team/onete.md
import { useSearchParams } from 'react-router-dom'
import CampingBooking from '../../components/places/CampingBooking'
import SlotBooking from '../../components/places/SlotBooking'

const TABS = [
  { id: 'camping', label: 'Camping' },
  { id: 'mese', label: 'Mese' },
  { id: 'padel', label: 'Padel' },
] as const

export default function Stay() {
  const [params, setParams] = useSearchParams()
  const active = TABS.find((t) => t.id === params.get('tip'))?.id ?? 'camping'

  return (
    <section className="mx-auto max-w-5xl p-4 sm:p-6">
      <h1 className="text-2xl font-bold">Cazare și camping</h1>
      <p className="mt-2 text-slate-700">
        Rezervările intră în același coș cu biletele. Prețurile includ toate comisioanele.
      </p>
      <div role="group" aria-label="Ce rezervi" className="mt-5 flex gap-1 border-b border-slate-300">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={active === t.id}
            onClick={() => setParams(t.id === 'camping' ? {} : { tip: t.id }, { replace: true })}
            className="-mb-px border-b-4 border-transparent px-4 py-3 font-semibold text-slate-600 aria-pressed:border-sky-800 aria-pressed:text-sky-900"
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {active === 'camping' ? <CampingBooking /> : <SlotBooking key={active} kind={active} />}
      </div>
    </section>
  )
}

// Owner: Onete. Task: docs/team/onete.md
import { useSearchParams } from 'react-router-dom'
import CampingBooking from '../../components/places/CampingBooking'
import SlotBooking from '../../components/places/SlotBooking'
import { Tabs } from '../../components/ui'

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
      <p className="mt-2 text-muted">
        Rezervările intră în același coș cu biletele. Prețurile includ toate comisioanele.
      </p>
      <Tabs
        label="Ce rezervi"
        tabs={[...TABS]}
        value={active}
        onChange={(id) => setParams(id === 'camping' ? {} : { tip: id }, { replace: true })}
        // lista de tab-uri depășește cu 1 px pe verticală și Firefox îi pune bară de derulare
        className="mt-5 [&>[role=tablist]]:overflow-y-hidden"
      >
        {active === 'camping' ? <CampingBooking /> : <SlotBooking key={active} kind={active} />}
      </Tabs>
    </section>
  )
}

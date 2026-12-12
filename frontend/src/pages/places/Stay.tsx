// Owner: Onete. Task: docs/team/onete.md
import { Link, useSearchParams } from 'react-router-dom'
import LodgingList from '../../components/festival/LodgingList'
import CampingBooking from '../../components/places/CampingBooking'
import SlotBooking from '../../components/places/SlotBooking'
import { Tabs } from '../../components/ui'

const TABS = [
  { id: 'camping', label: 'Camping' },
  { id: 'gazde', label: 'Cazare' },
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
        Rezervările intră în același coș cu biletele. Prețurile includ toate comisioanele. Vii din Constanța sau Mangalia? Ia{' '}
        <Link to="/transport" className="link">autobuzul spre festival</Link>.
      </p>
      <Tabs
        label="Ce rezervi"
        tabs={[...TABS]}
        value={active}
        onChange={(id) => setParams(id === 'camping' ? {} : { tip: id }, { replace: true })}
        // lista de tab-uri depășește cu 1 px pe verticală și Firefox îi pune bară de derulare
        className="mt-5 [&>[role=tablist]]:overflow-y-hidden [&>[role=tablist]]:[scrollbar-width:none]"
      >
        {active === 'camping' && <CampingBooking />}
        {active === 'gazde' && <LodgingList />}
        {(active === 'mese' || active === 'padel') && <SlotBooking key={active} kind={active} />}
      </Tabs>
    </section>
  )
}

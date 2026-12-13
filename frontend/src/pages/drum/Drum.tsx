// Drum: cum ajungi la festival și înapoi. Trei tab-uri, fiecare cu owner-ul lui:
// - „Autobuze” (Robert, pages/drum/Buses.tsx): autobuzele live pe hartă (GPS-ul telefonului din autobuz),
//   locul rezervat din timp, numerotat sau în picioare, cu QR verificat de șofer;
// - „Carpooling” (Ayan, pages/drum/Carpool.tsx): un fan cu mașină ia alți fani și împart costurile;
// - „Ride sharing” (Ayan, pages/drum/RideShare.tsx): locuri în mașini cu șoferi certificați NIBIRU, la tarif fix.
// Tab-ul ales stă în adresă (/drum?tab=carpooling), ca să poată fi trimis cu un link.
import { useSearchParams } from 'react-router-dom'
import { PageHeader, Tabs } from '../../components/ui'
import Buses from './Buses'
import Carpool from './Carpool'
import RideShare from './RideShare'

const TABS = [
  { id: 'autobuze', label: 'Autobuze' },
  { id: 'carpooling', label: 'Carpooling' },
  { id: 'ridesharing', label: 'Ride sharing' },
]

export default function Drum() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab')! : 'autobuze'

  return (
    <section className="mx-auto max-w-5xl p-4 sm:p-6">
      <PageHeader eyebrow="Festival" title="Drum" description="Cum ajungi la festival și înapoi: cu autobuzul, cu mașina unui alt fan sau cu un șofer certificat." />
      <Tabs tabs={TABS} value={tab} onChange={(id) => setParams({ tab: id }, { replace: true })} label="Cum ajungi">
        {tab === 'autobuze' ? <Buses /> : tab === 'carpooling' ? <Carpool key="carpool" /> : <RideShare key="certified" />}
      </Tabs>
    </section>
  )
}

// Owner: Alex (#270, #281, preluat de la Ayan). Merch-ul din live (/merch): un AI urmărește concertul, prinde
// momentele bune cu artistul, le decupează (Claude) și le redesenează (OpenAI), cu numele sau sloganul artistului.
// Organizatorul pune prețul pe artist și trimite modelele la artist; artistul alege ce păstrează la vânzare; fanii cumpără din galerie, pe pozele de produs.
import '@fontsource/anton/400.css'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { getMerchOptions, type MerchOptions } from '../../api/merch'
import { ArtistReview, Gallery, MyMerch } from '../../components/merch/Gallery'
import LiveCapture from '../../components/merch/LiveCapture'
import OrganizerMerch from '../../components/merch/OrganizerMerch'
import { ErrorState, PageHeader, PageSpinner, Tabs } from '../../components/ui'
import { useAuth } from '../../state/AuthContext'

type Tab = 'galerie' | 'ale-mele' | 'captura' | 'organizator' | 'de-aprobat'
const TABS: Tab[] = ['galerie', 'ale-mele', 'captura', 'organizator', 'de-aprobat']

export default function MerchStudio() {
  const { user } = useAuth()
  const [options, setOptions] = useState<MerchOptions | null>(null)
  const [error, setError] = useState<unknown>(null)
  const isArtist = user?.role === 'artist'
  const isOrganizer = user?.role === 'organizer'
  const canCapture = isArtist || user?.role === 'organizer'
  // tab-ul vine din adresă (#captura, #de-aprobat…), ca linkurile din meniu să meargă și când ești deja pe /merch
  const { hash } = useLocation()
  const navigate = useNavigate()
  const h = hash.slice(1)
  const tab: Tab = TABS.includes(h as Tab) ? (h as Tab) : 'galerie'

  useEffect(() => {
    getMerchOptions().then(setOptions, setError)
  }, [])

  const change = (t: string) => navigate({ hash: t }, { replace: true })

  const tabs = [
    { id: 'galerie', label: 'Galeria' },
    ...(user && !canCapture ? [{ id: 'ale-mele', label: 'Comenzile mele' }] : []),
    ...(canCapture ? [{ id: 'captura', label: 'Captură live' }] : []),
    ...(isOrganizer ? [{ id: 'organizator', label: 'Preț și stoc' }] : []),
    ...(isArtist ? [{ id: 'de-aprobat', label: 'Propuse de AI' }] : []),
  ]
  const current = tabs.some((t) => t.id === tab) ? tab : 'galerie'

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
      <PageHeader
        eyebrow="Merch din live"
        title={canCapture ? 'Merch făcut de AI din concert' : 'Momentele concertului, pe tricou'}
        description={canCapture
          ? 'Un AI urmărește live-ul, prinde momentele bune cu artistul, le decupează și le redesenează ca grafică de tricou, cu numele sau sloganul artistului. Organizatorul pune prețul, iar artistul alege ce păstrează la vânzare.'
          : 'Modelele sunt făcute de AI din momentele live-ului și alese de artist. Vezi tricoul, alege mărimea și plătește din portofel.'}
      />
      {error ? <ErrorState error={error} onRetry={() => { setError(null); getMerchOptions().then(setOptions, setError) }} />
        : !options ? <PageSpinner /> : (
          <Tabs tabs={tabs} value={current} onChange={change} label="Merch" className="mt-6">
            <div className="pt-6">
              {current === 'captura' ? <LiveCapture options={options} />
                : current === 'organizator' ? <OrganizerMerch options={options} />
                : current === 'de-aprobat' ? <ArtistReview options={options} />
                  : current === 'ale-mele' ? <MyMerch options={options} />
                    : <Gallery options={options} />}
            </div>
          </Tabs>
        )}
    </div>
  )
}

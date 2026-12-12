// Owner: Alex (#270, preluat de la Ayan). „Merch de la fani” (/merch): fanul își face tricoul sau hanoracul cu artistul
// preferat, dintr-un moment din live-ul NIBIRU. Claude găsește artistul în cadru și propune stilul; „Stil AI” (OpenAI, opțional) redesenează decupajul;
// efectele, textul și tricoul 3D sunt în browser. Ce publică fanul apare în galerie după acordul artistului.
import '@fontsource/anton/400.css'
import { useEffect, useState } from 'react'
import { getMerchOptions, type MerchOptions } from '../../api/merch'
import Editor from '../../components/merch/Editor'
import { ArtistReview, Gallery, MyMerch } from '../../components/merch/Gallery'
import { ErrorState, PageHeader, PageSpinner, Tabs } from '../../components/ui'
import { useAuth } from '../../state/AuthContext'

type Tab = 'creeaza' | 'galerie' | 'ale-mele' | 'de-aprobat'

export default function MerchStudio() {
  const { user } = useAuth()
  const [options, setOptions] = useState<MerchOptions | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [tab, setTab] = useState<Tab>(() => {
    const h = window.location.hash.slice(1)
    return (['creeaza', 'galerie', 'ale-mele', 'de-aprobat'] as Tab[]).includes(h as Tab) ? (h as Tab) : 'creeaza'
  })
  const isArtist = user?.role === 'artist'

  useEffect(() => {
    getMerchOptions().then(setOptions, setError)
  }, [])

  const change = (t: string) => {
    setTab(t as Tab)
    window.history.replaceState(null, '', `#${t}`)
  }

  const tabs = [
    { id: 'creeaza', label: 'Creează' },
    { id: 'galerie', label: 'Galeria' },
    ...(user ? [{ id: 'ale-mele', label: 'Ale mele' }] : []),
    ...(isArtist ? [{ id: 'de-aprobat', label: 'De aprobat' }] : []),
  ]

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
      <PageHeader
        eyebrow="Merch de la fani"
        title="Poartă-ți artistul pe tricou"
        description="Alege un moment din live: artistul pe scenă, artificiile, publicul. AI-ul decupează artistul și îi pune efecte; tu adaugi textul și vezi tricoul în 3D. Dacă îți iese ceva bun, îl publici, iar după ce artistul îl aprobă îl pot lua și alții."
      />
      {error ? <ErrorState error={error} onRetry={() => { setError(null); getMerchOptions().then(setOptions, setError) }} />
        : !options ? <PageSpinner /> : (
          <Tabs tabs={tabs} value={tabs.some((t) => t.id === tab) ? tab : 'creeaza'} onChange={change} label="Merch" className="mt-6">
            <div className="pt-6">
              {tab === 'galerie' ? <Gallery options={options} />
                : tab === 'ale-mele' && user ? <MyMerch options={options} />
                  : tab === 'de-aprobat' && isArtist ? <ArtistReview options={options} />
                    : <Editor options={options} />}
            </div>
          </Tabs>
        )}
    </div>
  )
}

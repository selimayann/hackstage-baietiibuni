// Owner: Onete. Task: docs/team/onete.md
import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { getFaq, getRegulament } from '../../api/client'
import Regulament from '../../components/places/Regulament'
import { useLoad } from '../../components/places/useLoad'
import { matches } from '../../components/places/utils'
import { cn, ErrorState, Input, PageHeader, PageSpinner } from '../../components/ui'

/** Categoriile din faq.json, în ordine. Evenimentele trimit aici cu ?categorie=<faq_category>. */
const LABELS: Record<string, string> = {
  bilete: 'Bilete și plată',
  acces: 'Acces',
  camping: 'Camping',
  rezervari: 'Mese și padel',
  transport: 'Transport',
}

export default function Faq() {
  const [params, setParams] = useSearchParams()
  const category = params.get('categorie')
  const { hash } = useLocation()
  const [query, setQuery] = useState('')
  const faq = useLoad('faq', getFaq)
  const rules = useLoad('regulament', getRegulament)

  // Linkul /intrebari-frecvente#regulament: ancora apare abia după ce se încarcă datele
  const ready = !faq.loading && !rules.loading
  useEffect(() => {
    if (ready && hash === '#regulament') document.getElementById('regulament')?.scrollIntoView()
  }, [ready, hash])

  const items = faq.data ?? []
  // Butoanele sunt pe pagină de la început, ca să nu împingă conținutul când vin datele
  const categories = [...new Set([...Object.keys(LABELS), ...items.map((i) => i.category)])]
  const found = items.filter((i) => (!category || i.category === category) && matches(`${i.question} ${i.answer}`, query))

  return (
    <section className="mx-auto max-w-3xl p-4 sm:p-6">
      <PageHeader
        eyebrow="Ajutor"
        title="Întrebări frecvente"
        description={<>Regulile complete sunt în <a href="#regulament" className="link">regulament</a>.</>}
      />

      <div className="mt-5">
        <Input
          label="Caută în întrebări"
          hideLabel
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Caută, de exemplu minori sau parcare"
        />
      </div>
      <div role="group" aria-label="Categorii" className="mt-3 flex flex-wrap gap-2">
        {[null, ...categories].map((c) => (
          <button
            key={c ?? 'toate'}
            type="button"
            aria-pressed={category === c}
            onClick={() => setParams(c ? { categorie: c } : {}, { replace: true })}
            className={cn(
              'min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ring-inset',
              category === c ? 'bg-primary text-on-primary ring-primary' : 'bg-surface ring-line-strong hover:bg-subtle',
            )}
          >
            {c ? (LABELS[c] ?? c) : 'Toate'}
          </button>
        ))}
      </div>

      {faq.error !== undefined && <ErrorState className="mt-4" error={faq.error} onRetry={faq.reload} />}
      {/* Cât se încarcă, textele ocupă un ecran întreg: ce e sub ele nu sare când apar */}
      {faq.loading && <div className="min-h-dvh"><PageSpinner label="Se încarcă întrebările…" /></div>}
      {faq.data && found.length === 0 && (
        <p role="status" className="mt-6 text-muted">Nicio întrebare găsită. Încearcă alt cuvânt sau altă categorie.</p>
      )}
      {categories.filter((c) => found.some((i) => i.category === c)).map((c) => (
        <section key={c} className="mt-7">
          <h2 className="text-lg font-bold">{LABELS[c] ?? c}</h2>
          <div className="mt-2 divide-y divide-line overflow-hidden rounded-3xl bg-surface ring-1 ring-line ring-inset">
            {found.filter((i) => i.category === c).map((i) => (
              <details key={i.id} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-medium focus-visible:-outline-offset-3 [&::-webkit-details-marker]:hidden">
                  {i.question}
                  <ChevronDown aria-hidden className="size-5 shrink-0 group-open:rotate-180" />
                </summary>
                <p className="px-5 pb-5 text-muted">{i.answer}</p>
              </details>
            ))}
          </div>
        </section>
      ))}

      <section id="regulament" className="mt-12 scroll-mt-6 border-t border-line pt-6">
        <h2 className="text-2xl font-bold">Regulament</h2>
        {rules.error !== undefined && <ErrorState className="mt-4" error={rules.error} onRetry={rules.reload} />}
        {rules.loading && <div className="min-h-dvh"><PageSpinner label="Se încarcă regulamentul…" /></div>}
        {rules.data && <div className="mt-3"><Regulament markdown={rules.data.markdown} /></div>}
      </section>
    </section>
  )
}

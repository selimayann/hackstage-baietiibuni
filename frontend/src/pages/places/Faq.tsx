// Owner: Onete. Task: docs/team/onete.md
import { useEffect, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { getFaq, getRegulament } from '../../api/client'
import Regulament from '../../components/places/Regulament'
import { LoadError, Loading } from '../../components/places/Status'
import { useLoad } from '../../components/places/useLoad'
import { matches } from '../../components/places/utils'

/** Evenimentele trimit aici cu ?categorie=<faq_category>. */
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
  const categories = [...new Set(items.map((i) => i.category))]
  const found = items.filter((i) => (!category || i.category === category) && matches(`${i.question} ${i.answer}`, query))

  return (
    <section className="mx-auto max-w-3xl p-4 sm:p-6">
      <h1 className="text-2xl font-bold">Întrebări frecvente</h1>
      <p className="mt-2">
        Regulile complete sunt în <a href="#regulament" className="font-semibold text-sky-800 underline">regulament</a>.
      </p>

      <label className="relative mt-5 block">
        <span className="sr-only">Caută în întrebări</span>
        <Search aria-hidden className="absolute top-3 left-3 size-5 text-slate-500" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Caută, de exemplu minori sau parcare"
          className="w-full rounded-lg border border-slate-400 bg-white py-2.5 pr-3 pl-10 text-slate-900"
        />
      </label>
      <div role="group" aria-label="Categorii" className="mt-3 flex flex-wrap gap-2">
        {[null, ...categories].map((c) => (
          <button
            key={c ?? 'toate'}
            type="button"
            aria-pressed={category === c}
            onClick={() => setParams(c ? { categorie: c } : {}, { replace: true })}
            className="min-h-10 rounded-full border border-slate-400 px-4 text-sm font-medium aria-pressed:border-sky-800 aria-pressed:bg-sky-800 aria-pressed:text-white"
          >
            {c ? (LABELS[c] ?? c) : 'Toate'}
          </button>
        ))}
      </div>

      {faq.error !== undefined && <LoadError error={faq.error} onRetry={faq.reload} />}
      {faq.loading && <Loading label="Se încarcă întrebările…" />}
      {faq.data && found.length === 0 && (
        <p role="status" className="mt-6 text-slate-700">Nicio întrebare găsită. Încearcă alt cuvânt sau altă categorie.</p>
      )}
      {categories.filter((c) => found.some((i) => i.category === c)).map((c) => (
        <section key={c} className="mt-7">
          <h2 className="text-lg font-bold">{LABELS[c] ?? c}</h2>
          <div className="mt-2 divide-y divide-slate-200 rounded-xl border border-slate-300">
            {found.filter((i) => i.category === c).map((i) => (
              <details key={i.id} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-4 font-medium [&::-webkit-details-marker]:hidden">
                  {i.question}
                  <ChevronDown aria-hidden className="size-5 shrink-0 group-open:rotate-180" />
                </summary>
                <p className="px-4 pb-4 text-slate-700">{i.answer}</p>
              </details>
            ))}
          </div>
        </section>
      ))}

      <section id="regulament" className="mt-12 scroll-mt-6 border-t border-slate-300 pt-6">
        <h2 className="text-2xl font-bold">Regulament</h2>
        {rules.error !== undefined && <LoadError error={rules.error} onRetry={rules.reload} />}
        {rules.loading && <Loading label="Se încarcă regulamentul…" />}
        {rules.data && <div className="mt-3"><Regulament markdown={rules.data.markdown} /></div>}
      </section>
    </section>
  )
}

// Owner: Onete (merch din live, pasul organizatorului). Ce face organizatorul înainte ca artistul să vadă modelele:
// aruncă ce nu merge, trimite restul la artist cu prețurile artistului și ține stocul de haine de la Standul de merch.
import { Check, Package, Send, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  getOrganizerMerch, rejectMerchAsOrganizer, sendMerchToArtist, setMerchArtistPrices, setMerchStock,
  type MerchOptions, type MerchOrganizer, type MerchProduct,
} from '../../api/merch'
import { Button, Card, EmptyState, ErrorState, formatRON, Input, Select, Spinner, cn } from '../ui'
import MerchPreview, { type PreviewItem } from './MerchPreview'
import TeeThumb from './TeeThumb'

const PRODUCTS: MerchProduct[] = ['tricou', 'hanorac']

export default function OrganizerMerch({ options }: { options: MerchOptions }) {
  const [data, setData] = useState<MerchOrganizer | null>(null)
  const [error, setError] = useState<unknown>(null)
  const load = useCallback(() => { setError(null); getOrganizerMerch().then(setData, setError) }, [])
  useEffect(load, [load])

  if (error) return <ErrorState error={error} onRetry={load} />
  if (!data) return <Spinner />
  return (
    <div className="space-y-12">
      <Queue data={data} options={options} reload={load} />
      <Prices data={data} options={options} onSaved={load} />
      <Stock data={data} options={options} onSaved={load} />
    </div>
  )
}

function Queue({ data, options, reload }: { data: MerchOrganizer; options: MerchOptions; reload: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<PreviewItem | null>(null)
  const hex = (id: string) => options.colors.find((c) => c.id === id)?.hex ?? '#141414'
  const priceOf = (slug: string) => data.prices.find((p) => p.artist_slug === slug)

  async function act(id: string, fn: () => Promise<unknown>) {
    setBusy(id)
    setError(null)
    try { await fn(); reload() } catch (e) { setError(e instanceof Error ? e.message : 'Nu a mers. Încearcă din nou.') } finally { setBusy(null) }
  }

  return (
    <section aria-labelledby="de-trimis">
      <h2 id="de-trimis" className="text-2xl">De trimis la artist</h2>
      <p className="mb-4 mt-1 text-sm text-muted">
        Modelele făcute de AI din concerte. Aruncă ce nu merge; restul pleacă la artist cu prețurile lui, de mai jos, iar el alege ce păstrează la vânzare.
      </p>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      {data.queue.length === 0 ? (
        <EmptyState icon={<Check className="size-8" aria-hidden />} title="Nimic de trimis"
          description="Modelele din „Captură live” apar aici, înainte să ajungă la artist." />
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {data.queue.map((d) => {
            const p = priceOf(d.artist_slug)
            return (
              <Card as="li" key={d.id} padding="sm" className="flex flex-col">
                <button type="button" className="block w-full overflow-hidden rounded-2xl bg-canvas" aria-label={`Previzualizează ${d.title}`}
                  onClick={() => setPreview({ title: d.title, image: d.image_url, product: d.product, color: d.color, subtitle: d.artist_name,
                    prices: p ? { tricou: p.tricou, hanorac: p.hanorac } : d.prices })}>
                  <TeeThumb product={d.product} color={hex(d.color)} image={d.image_url} className="aspect-[4/5] w-full" label={d.title} />
                </button>
                <div className="flex flex-1 flex-col gap-2 px-1.5 pt-3">
                  <p className="font-semibold leading-tight">{d.title}</p>
                  <p className="text-sm text-muted">
                    {d.artist_name} · tricou {formatRON(p?.tricou ?? d.prices.tricou)}, hanorac {formatRON(p?.hanorac ?? d.prices.hanorac)}
                  </p>
                  <Input label="Motivul, dacă îl arunci" hideLabel placeholder="De ce îl arunci (opțional)" maxLength={200}
                    value={reasons[d.id] ?? ''} onChange={(e) => setReasons((r) => ({ ...r, [d.id]: e.target.value }))} />
                  <div className="mt-auto flex flex-wrap gap-2">
                    <Button size="sm" loading={busy === d.id} onClick={() => act(d.id, () => sendMerchToArtist(d.id))}
                      icon={<Send className="size-3.5" aria-hidden />}>Trimite la artist</Button>
                    <Button size="sm" variant="ghost" disabled={busy === d.id} onClick={() => act(d.id, () => rejectMerchAsOrganizer(d.id, reasons[d.id]))}
                      icon={<X className="size-3.5" aria-hidden />}>Arunc</Button>
                  </div>
                </div>
              </Card>
            )
          })}
        </ul>
      )}
      <MerchPreview item={preview} options={options} onClose={() => setPreview(null)} />
    </section>
  )
}

function Prices({ data, options, onSaved }: { data: MerchOrganizer; options: MerchOptions; onSaved: () => void }) {
  // întâi artiștii cu modele în așteptare, apoi cei cu preț pus, apoi restul
  const waiting = useMemo(() => new Set(data.queue.map((d) => d.artist_slug)), [data.queue])
  const sorted = useMemo(() => [...data.prices].sort((a, b) =>
    Number(waiting.has(b.artist_slug)) - Number(waiting.has(a.artist_slug)) || Number(b.custom) - Number(a.custom)), [data.prices, waiting])
  const [slug, setSlug] = useState(sorted[0]?.artist_slug ?? '')
  const current = data.prices.find((p) => p.artist_slug === slug)
  const [draft, setDraft] = useState<Record<MerchProduct, string>>({ tricou: '', hanorac: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => {
    if (current) setDraft({ tricou: String(current.tricou), hanorac: String(current.hanorac) })
    setMsg(null)
  }, [current])

  async function save() {
    setBusy(true)
    setMsg(null)
    try {
      const r = await setMerchArtistPrices(slug, { tricou: Number(draft.tricou), hanorac: Number(draft.hanorac) })
      setMsg({ ok: true, text: `Salvat pentru ${r.artist_name}. Modelele trimise de acum pleacă la artist cu prețurile astea.` })
      onSaved()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Nu am putut salva prețurile.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="preturi">
      <h2 id="preturi" className="text-2xl">Prețul pe artist</h2>
      <p className="mb-4 mt-1 text-sm text-muted">
        Se aplică la modelele trimise la artist de acum înainte. Ce a văzut deja artistul își păstrează prețul.
      </p>
      <Card padding="md" className="space-y-4">
        {/* fără texte sub câmpuri: limitele stau în etichetă, ca toate trei să fie pe aceeași linie */}
        <div className="grid gap-4 md:grid-cols-[1.4fr_1fr_1fr]">
          <Select label="Artistul" value={slug} onChange={(e) => setSlug(e.target.value)}
            options={sorted.map((p) => ({
              value: p.artist_slug,
              label: `${p.artist_name}${waiting.has(p.artist_slug) ? ' · are modele de trimis' : p.custom ? '' : ' · preț de pornire'}`,
            }))} />
          {PRODUCTS.map((p) => {
            const r = data.ranges[p]
            const name = options.products.find((x) => x.id === p)?.name ?? p
            return (
              <Input key={p} label={`${name}, ${r.min}–${r.max} lei`} type="number" inputMode="decimal" min={r.min} max={r.max} step={1}
                value={draft[p]} onChange={(e) => setDraft((d) => ({ ...d, [p]: e.target.value }))} />
            )
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-sm text-muted">
            Artistul primește {Math.round(options.artist_share * 100)}%:{' '}
            <span className="text-ink">{formatRON(Number(draft.tricou || 0) * options.artist_share)}</span> pe tricou,{' '}
            <span className="text-ink">{formatRON(Number(draft.hanorac || 0) * options.artist_share)}</span> pe hanorac.
          </p>
          <Button onClick={save} loading={busy} disabled={!slug}>Salvează prețurile</Button>
        </div>
      </Card>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={cn('mt-2 text-sm', msg.ok ? 'text-success' : 'text-danger')}>{msg.text}</p>}
    </section>
  )
}

function Stock({ data, options, onSaved }: { data: MerchOrganizer; options: MerchOptions; onSaved: () => void }) {
  const [product, setProduct] = useState<MerchProduct>('tricou')
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const key = (c: string, s: string) => `${product}:${c}:${s}`
  const value = (c: string, s: string) => draft[key(c, s)] ?? String(data.stock[product][c][s])
  const changed = Object.keys(draft).filter((k) => {
    const [p, c, s] = k.split(':') as [MerchProduct, string, string]
    return draft[k] !== String(data.stock[p][c][s])
  })
  const total = (p: MerchProduct) => Object.values(data.stock[p]).reduce((n, sizes) => n + Object.values(sizes).reduce((a, b) => a + b, 0), 0)

  async function save() {
    setBusy(true)
    setMsg(null)
    try {
      await setMerchStock(changed.map((k) => {
        const [p, color, size] = k.split(':') as [MerchProduct, string, string]
        return { product: p, color, size, qty: Number(draft[k]) }
      }))
      setDraft({})
      setMsg({ ok: true, text: 'Stocul e salvat.' })
      onSaved()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Nu am putut salva stocul.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="stoc">
      <h2 id="stoc" className="text-2xl">Stocul de la Standul de merch</h2>
      <p className="mb-4 mt-1 text-sm text-muted">
        Haine goale, pe care se tipărește modelul la comandă. O mărime cu 0 nu se mai poate cumpăra; sub {data.low_stock} bucăți primești o notificare.
      </p>
      <div role="radiogroup" aria-label="Produsul" className="mb-3 flex gap-2">
        {PRODUCTS.map((p) => (
          <button key={p} type="button" role="radio" aria-checked={product === p} onClick={() => setProduct(p)}
            className={cn('rounded-full px-4 py-2 text-sm font-semibold transition', product === p ? 'bg-ink text-canvas' : 'bg-subtle hover:bg-line-strong')}>
            {options.products.find((x) => x.id === p)?.name} · {total(p)} buc.
          </button>
        ))}
      </div>
      <Card padding="none" className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th scope="col" className="p-3 font-medium">Culoarea</th>
              {options.sizes.map((s) => <th key={s} scope="col" className="p-3 text-center font-medium">{s}</th>)}
            </tr>
          </thead>
          <tbody>
            {options.colors.map((c) => (
              <tr key={c.id} className="border-b border-line last:border-0">
                <th scope="row" className="p-3 text-left font-medium">
                  <span className="inline-flex items-center gap-2">
                    <span className="size-4 rounded-full ring-1 ring-line-strong" style={{ background: c.hex }} aria-hidden />{c.name}
                  </span>
                </th>
                {options.sizes.map((s) => {
                  const v = Number(value(c.id, s))
                  return (
                    <td key={s} className="p-1.5">
                      <input type="number" min={0} max={9999} inputMode="numeric" aria-label={`${c.name}, ${s}`} value={value(c.id, s)}
                        onChange={(e) => setDraft((d) => ({ ...d, [key(c.id, s)]: e.target.value }))}
                        className={cn('w-full min-w-14 rounded-xl bg-subtle px-2 py-2 text-center tabular-nums outline-none focus:ring-2 focus:ring-primary',
                          v <= 0 ? 'text-danger' : v <= data.low_stock && 'text-warning')} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={save} loading={busy} disabled={changed.length === 0} icon={<Package className="size-4" aria-hidden />}>
          Salvează stocul{changed.length ? ` (${changed.length})` : ''}
        </Button>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={cn('text-sm', msg.ok ? 'text-success' : 'text-danger')}>{msg.text}</p>}
      </div>
    </section>
  )
}

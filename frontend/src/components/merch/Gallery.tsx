// Owner: Ayan (texte pentru merch-ul din live: Alex, #281). Galeria designurilor aprobate de artiști, fereastra de cumpărare și listele contului.
import { Check, Package, Send, Shirt, Trash2, X } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import {
  deleteMerchDesign, getMerchGallery, getMyMerchDesigns, getMyMerchOrders, getPendingMerch, orderMerch,
  publishMerchDesign, reviewMerchDesign,
  type MerchDesign, type MerchOptions, type MerchOrder, type MerchProduct, type MerchStatus,
} from '../../api/merch'
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, formatRON, Input, Select, Spinner, type BadgeTone } from '../ui'
import BuyPanel from './BuyPanel'
import TeeThumb from './TeeThumb'

// three.js (~620 kB) se încarcă abia când cineva deschide un model în 3D, nu odată cu galeria
const Garment3D = lazy(() => import('./Garment3D'))

const hexOf = (options: MerchOptions, id: string) => options.colors.find((c) => c.id === id)?.hex ?? '#141414'

export const STATUS: Record<MerchStatus, { label: string; tone: BadgeTone }> = {
  private: { label: 'Doar al tău', tone: 'neutral' },
  pending: { label: 'Așteaptă artistul', tone: 'warning' },
  public: { label: 'În galerie', tone: 'success' },
  rejected: { label: 'Neaprobat', tone: 'danger' },
}

function useImage(url: string | null) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  useEffect(() => {
    setImg(null)
    if (!url) return
    const i = new Image()
    i.onload = () => setImg(i)
    i.src = url
    return () => { i.onload = null }
  }, [url])
  return img
}

/** Fereastra unui design: tricoul în 3D și cumpărarea. */
export function DesignDialog({ design, options, onClose, onBought }: {
  design: MerchDesign | null; options: MerchOptions; onClose: () => void; onBought?: () => void
}) {
  const [product, setProduct] = useState<MerchProduct>('tricou')
  const [color, setColor] = useState('negru')
  const img = useImage(design?.image_url ?? null)
  useEffect(() => {
    if (design) { setProduct(design.product); setColor(design.color) }
  }, [design])
  if (!design) return null
  return (
    <Dialog open={!!design} onClose={onClose} size="lg" title={design.title}
      description={`${design.artist_name} · design de ${design.designer}${design.sales ? ` · ${design.sales} vândute` : ''}`}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Suspense fallback={<TeeThumb product={product} color={hexOf(options, color)} image={design.image_url} className="aspect-[4/5] w-full rounded-2xl bg-canvas p-6" label={design.title} />}>
          <Garment3D product={product} color={hexOf(options, color)} art={img} className="aspect-[4/5] w-full rounded-2xl bg-canvas"
            label={`${design.title}, pe ${product}`} />
        </Suspense>
        <BuyPanel options={options} product={product} color={color} onProduct={setProduct} onColor={setColor}
          approved={design.status === 'public'}
          onBuy={async (size, qty) => {
            const r = await orderMerch({ design_id: design.id, product, color, size, qty })
            onBought?.()
            return { order: r.order, balance: r.balance }
          }} />
      </div>
    </Dialog>
  )
}

function DesignCard({ d, options, onOpen, children }: { d: MerchDesign; options: MerchOptions; onOpen?: () => void; children?: React.ReactNode }) {
  return (
    <Card as="li" padding="sm" interactive={!!onOpen} className="flex flex-col">
      <button type="button" onClick={onOpen} disabled={!onOpen} className="block overflow-hidden rounded-2xl bg-canvas text-left disabled:cursor-default"
        aria-label={onOpen ? `Vezi ${d.title} în 3D` : undefined}>
        <TeeThumb product={d.product} color={hexOf(options, d.color)} image={d.image_url} className="aspect-[4/5] w-full" label={d.title} />
      </button>
      <div className="flex flex-1 flex-col gap-1 px-1.5 pt-3">
        <p className="font-semibold leading-tight">{d.title}</p>
        <p className="text-sm text-muted">{d.artist_name} · de {d.designer}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
          {d.status === 'public' ? <span className="text-sm">de la {formatRON(d.price_from)}</span> : <Badge tone={STATUS[d.status].tone}>{STATUS[d.status].label}</Badge>}
          {d.sales > 0 && <span className="text-xs text-faint">{d.sales} vândute</span>}
        </div>
        {children}
      </div>
    </Card>
  )
}

export function Gallery({ options }: { options: MerchOptions }) {
  const [artist, setArtist] = useState('')
  const [sort, setSort] = useState<'new' | 'top'>('new')
  const [items, setItems] = useState<MerchDesign[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [open, setOpen] = useState<MerchDesign | null>(null)
  const load = useCallback(() => {
    setError(null)
    getMerchGallery({ artist: artist || undefined, sort }).then(setItems, setError)
  }, [artist, sort])
  useEffect(load, [load])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <Select label="Artistul" hideLabel value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="Toți artiștii"
          options={options.artists.map((a) => ({ value: a.slug, label: a.name }))} className="min-w-56" />
        <Select label="Ordinea" hideLabel value={sort} onChange={(e) => setSort(e.target.value as 'new' | 'top')}
          options={[{ value: 'new', label: 'Cele mai noi' }, { value: 'top', label: 'Cele mai cumpărate' }]} />
      </div>
      {error ? <ErrorState error={error} onRetry={load} /> : !items ? <Spinner /> : items.length === 0 ? (
        <EmptyState icon={<Shirt className="size-8" aria-hidden />} title="Încă nu e niciun design aici"
          description="Modelele apar aici după ce artistul le alege din cele făcute de AI din live." />
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {items.map((d) => <DesignCard key={d.id} d={d} options={options} onOpen={() => setOpen(d)} />)}
        </ul>
      )}
      <DesignDialog design={open} options={options} onClose={() => setOpen(null)} onBought={load} />
    </div>
  )
}

export function MyMerch({ options }: { options: MerchOptions }) {
  const [items, setItems] = useState<MerchDesign[] | null>(null)
  const [orders, setOrders] = useState<MerchOrder[]>([])
  const [error, setError] = useState<unknown>(null)
  const [open, setOpen] = useState<MerchDesign | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const load = useCallback(() => {
    setError(null)
    Promise.all([getMyMerchDesigns(), getMyMerchOrders()]).then(([d, o]) => { setItems(d); setOrders(o) }, setError)
  }, [])
  useEffect(load, [load])

  async function act(id: string, fn: () => Promise<unknown>) {
    setBusy(id)
    try { await fn(); load() } catch (e) { setError(e) } finally { setBusy(null) }
  }

  if (error) return <ErrorState error={error} onRetry={load} />
  if (!items) return <Spinner />
  return (
    <div className="space-y-10">
      {items.length === 0 ? (orders.length > 0 ? null :
        <EmptyState icon={<Shirt className="size-8" aria-hidden />} title="Nu ai încă nicio comandă" description="Ce cumperi din galerie apare aici, cu codul de ridicare." />
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {items.map((d) => (
            <DesignCard key={d.id} d={d} options={options} onOpen={d.status === 'rejected' ? undefined : () => setOpen(d)}>
              {d.reject_reason && <p className="text-xs text-danger">Motivul: {d.reject_reason}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(d.status === 'private' || d.status === 'rejected') && (
                  <Button size="sm" variant="secondary" loading={busy === d.id} onClick={() => act(d.id, () => publishMerchDesign(d.id))}
                    icon={<Send className="size-3.5" aria-hidden />}>Publică</Button>
                )}
                <Button size="sm" variant="ghost" aria-label={`Șterge ${d.title}`} onClick={() => act(d.id, () => deleteMerchDesign(d.id))}
                  icon={<Trash2 className="size-3.5" aria-hidden />} />
              </div>
            </DesignCard>
          ))}
        </ul>
      )}
      {orders.length > 0 && (
        <section aria-labelledby="comenzi-merch">
          <h2 id="comenzi-merch" className="mb-4 text-2xl">Comenzile tale</h2>
          <ul className="space-y-2">
            {orders.map((o) => (
              <Card as="li" key={o.id} padding="sm" className="flex items-center gap-4">
                <Package className="size-5 shrink-0 text-muted" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{o.qty} × {o.product_name} „{o.title}”, {o.size}</p>
                  <p className="text-sm text-muted">{o.pickup}: <span className="font-mono text-ink">{o.code}</span></p>
                </div>
                <span className="font-semibold">{o.total_label}</span>
              </Card>
            ))}
          </ul>
        </section>
      )}
      <DesignDialog design={open} options={options} onClose={() => setOpen(null)} onBought={load} />
    </div>
  )
}

/** Pentru contul de artist: modelele făcute de AI din live-ul lui. Alege ce păstrează la vânzare. */
export function ArtistReview({ options }: { options: MerchOptions }) {
  const [items, setItems] = useState<MerchDesign[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const load = useCallback(() => { setError(null); getPendingMerch().then(setItems, setError) }, [])
  useEffect(load, [load])

  async function review(id: string, approve: boolean) {
    setBusy(id)
    try { await reviewMerchDesign(id, approve, reasons[id]); load() } catch (e) { setError(e) } finally { setBusy(null) }
  }

  if (error) return <ErrorState error={error} onRetry={load} />
  if (!items) return <Spinner />
  if (items.length === 0) {
    return <EmptyState icon={<Check className="size-8" aria-hidden />} title="Nicio propunere nouă" description="Pornește „Captură live” în timpul concertului: modelele făcute de AI apar aici, iar tu alegi ce păstrezi la vânzare." />
  }
  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {items.map((d) => (
        <DesignCard key={d.id} d={d} options={options}>
          <div className="mt-3 space-y-2">
            <Input label="Notă, dacă îl arunci" hideLabel placeholder="De ce îl arunci (opțional)" maxLength={200}
              value={reasons[d.id] ?? ''} onChange={(e) => setReasons((r) => ({ ...r, [d.id]: e.target.value }))} />
            <div className="flex gap-2">
              <Button size="sm" loading={busy === d.id} onClick={() => review(d.id, true)} icon={<Check className="size-4" aria-hidden />}>Păstrez la vânzare</Button>
              <Button size="sm" variant="danger" disabled={busy === d.id} onClick={() => review(d.id, false)} icon={<X className="size-4" aria-hidden />}>Arunc</Button>
            </div>
          </div>
        </DesignCard>
      ))}
    </ul>
  )
}

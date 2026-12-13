// Owner: Onete (merch din live). Previzualizarea unui model, pentru organizator: printul mare și haina pe care
// stă, pe tricou sau pe hanorac, în fiecare culoare. Nu cumpără nimic și nu schimbă modelul.
import { useEffect, useState } from 'react'
import type { MerchOptions, MerchPrices, MerchProduct } from '../../api/merch'
import { Dialog, formatRON } from '../ui'
import { ProductPicker, Swatches } from './BuyPanel'
import TeeThumb from './TeeThumb'

export interface PreviewItem {
  title: string
  image: string
  product: MerchProduct
  color: string
  subtitle?: string
  prices?: MerchPrices
}

export default function MerchPreview({ item, options, onClose }: { item: PreviewItem | null; options: MerchOptions; onClose: () => void }) {
  const [product, setProduct] = useState<MerchProduct>('tricou')
  const [color, setColor] = useState('negru')
  useEffect(() => {
    if (item) { setProduct(item.product); setColor(item.color) }
  }, [item])
  if (!item) return null
  const hex = options.colors.find((c) => c.id === color)?.hex ?? '#141414'
  return (
    <Dialog open={!!item} onClose={onClose} size="lg" title={item.title} description={item.subtitle}>
      <div className="grid gap-5 sm:grid-cols-2">
        <TeeThumb product={product} color={hex} image={item.image} className="aspect-[4/5] w-full rounded-2xl bg-canvas" label={`${item.title}, pe ${product}`} />
        <div className="space-y-4">
          <ProductPicker options={options} product={product} onProduct={setProduct} prices={item.prices} />
          <Swatches options={options} color={color} onColor={setColor} />
          {/* printul singur, cum iese la tipar, pe culoarea hainei */}
          <div className="rounded-2xl p-3" style={{ background: hex }}>
            <img src={item.image} alt={`Printul „${item.title}”`} className="mx-auto max-h-80 w-auto" />
          </div>
          {item.prices && (
            <p className="text-xs text-muted">
              Prețul artistului: tricou {formatRON(item.prices.tricou)}, hanorac {formatRON(item.prices.hanorac)}.
            </p>
          )}
        </div>
      </div>
    </Dialog>
  )
}

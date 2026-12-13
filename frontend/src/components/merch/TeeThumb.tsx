// Owner: Ayan. Miniatura plată a produsului (SVG), pentru galerie: o singură scenă 3D pe pagină e destul.
import type { MerchProduct } from '../../api/merch'
import { cn } from '../ui'
import { SVG_PRINT, svgOutline } from './silhouette'

const paths: Partial<Record<MerchProduct, string>> = {}

export default function TeeThumb({ product, color, image, className, label }: {
  product: MerchProduct
  color: string
  image: string | null
  className?: string
  label?: string
}) {
  const d = (paths[product] ??= svgOutline(product))
  const pr = SVG_PRINT[product].print
  const w = pr.width, h = w * (4 / 3)
  return (
    <svg viewBox="-1.45 -2.05 2.9 3.4" className={cn('block', className)} role="img"
      aria-label={label ?? (product === 'tricou' ? 'Tricou' : 'Hanorac')}>
      {product === 'hanorac' && (
        <path d="M0 -1.98 C0.42 -1.98 0.6 -1.6 0.52 -1.2 L0.3 -1.04 L-0.3 -1.04 L-0.52 -1.2 C-0.6 -1.6 -0.42 -1.98 0 -1.98Z"
          fill={color} stroke="rgba(0,0,0,0.25)" strokeWidth="0.015" />
      )}
      <path d={d} fill={color} stroke="rgba(0,0,0,0.25)" strokeWidth="0.015" />
      {image && <image href={image} x={-w / 2} y={-pr.top} width={w} height={h} preserveAspectRatio="xMidYMid meet" />}
    </svg>
  )
}

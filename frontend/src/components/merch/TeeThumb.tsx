// Owner: Ayan (pozele de produs: Alex). Miniatura produsului, pentru galerie: o singură scenă 3D pe pagină e destul.
// Pentru culorile din magazin folosim fotografii reale de mockup (./photos), cu printul pus pe piept.
// Sursele (licența Pexels: gratuit, și comercial, fără atribuire obligatorie; le notăm oricum):
// - tricoul: „A blank white shirt”, Mr. Mockup, https://www.pexels.com/photo/a-blank-white-shirt-12025472/
// - hanoracul: Anna Nekrashevich, https://www.pexels.com/photo/6786666/ (pe umeraș; mâna care îl ținea e scoasă)
// Poza albă e decupată de fundal și colorată în cele 4 culori, cu cutele și umbrele ei. Pentru alte culori rămâne silueta plată.
import type { MerchProduct } from '../../api/merch'
import { cn } from '../ui'
import { SVG_PRINT, svgOutline } from './silhouette'

const paths: Partial<Record<MerchProduct, string>> = {}

/** Culorile din `core/merch.py` (COLORS), după hex. */
const COLOR_IDS: Record<string, string> = { '#141414': 'negru', '#f2efe8': 'alb', '#d9c7a2': 'nisip', '#1f3a5a': 'ocean' }
const PHOTOS = import.meta.glob('./photos/*.webp', { query: '?url', import: 'default', eager: true }) as Record<string, string>
/** Unde cade printul în poză (fracții din lățime/înălțime), măsurat pe masca hainei din fiecare poză. */
const PRINT_BOX: Record<MerchProduct, { left: number; top: number; width: number }> = {
  tricou: { left: 0.33, top: 0.29, width: 0.34 },
  hanorac: { left: 0.31, top: 0.24, width: 0.36 },
}

const pct = (n: number) => `${(n * 100).toFixed(2)}%`

export default function TeeThumb({ product, color, image, className, label }: {
  product: MerchProduct
  color: string
  image: string | null
  className?: string
  label?: string
}) {
  const name = label ?? (product === 'tricou' ? 'Tricou' : 'Hanorac')
  const photo = PHOTOS[`./photos/${product}-${COLOR_IDS[color.toLowerCase()]}.webp`]
  if (photo) {
    const box = PRINT_BOX[product]
    return (
      <div className={cn('relative overflow-hidden', className)} role="img" aria-label={name}>
        {/* poza are 4:5; o centrăm, iar ce iese din cutie se taie egal sus și jos */}
        <div className="absolute inset-x-0 top-1/2 aspect-[4/5] -translate-y-1/2">
          <img src={photo} alt="" className="absolute inset-0 size-full" draggable={false} />
          {image && (
            <img src={image} alt="" draggable={false} className="absolute aspect-[3/4] object-contain"
              style={{ left: pct(box.left), top: pct(box.top), width: pct(box.width), filter: 'saturate(.95) contrast(.97)' }} />
          )}
        </div>
      </div>
    )
  }
  const d = (paths[product] ??= svgOutline(product))
  const pr = SVG_PRINT[product].print
  const w = pr.width, h = w * (4 / 3)
  return (
    <svg viewBox="-1.45 -2.05 2.9 3.4" className={cn('block', className)} role="img" aria-label={name}>
      {product === 'hanorac' && (
        <path d="M0 -1.98 C0.42 -1.98 0.6 -1.6 0.52 -1.2 L0.3 -1.04 L-0.3 -1.04 L-0.52 -1.2 C-0.6 -1.6 -0.42 -1.98 0 -1.98Z"
          fill={color} stroke="rgba(0,0,0,0.25)" strokeWidth="0.015" />
      )}
      <path d={d} fill={color} stroke="rgba(0,0,0,0.25)" strokeWidth="0.015" />
      {image && <image href={image} x={-w / 2} y={-pr.top} width={w} height={h} preserveAspectRatio="xMidYMid meet" />}
    </svg>
  )
}

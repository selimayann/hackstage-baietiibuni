// Owner: Ayan. Previzualizarea 3D a produsului cu designul pe el: se rotește singur, iar omul îl poate întoarce
// cu degetul sau cu mouse-ul. Fără WebGL, arătăm miniatura plată (TeeThumb).
import { RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { MerchProduct } from '../../api/merch'
import { cn } from '../ui'
import { GarmentStage, MODEL_CREDITS, webglAvailable } from './garment'
import TeeThumb from './TeeThumb'

interface Props {
  product: MerchProduct
  /** culoarea materialului (hex) */
  color: string
  /** printul: canvasul editorului sau imaginea unui design salvat */
  art: HTMLCanvasElement | HTMLImageElement | null
  /** crește la fiecare schimbare a canvasului, ca textura să se redeseneze */
  version?: number
  /** culoarea luminii din spate */
  accent?: string
  /** 0.7 piept mic, 1 normal, 1.35 toată fața */
  printScale?: number
  className?: string
  label?: string
}

export default function Garment3D({ product, color, art, version = 0, accent = '#ff3d9a', printScale = 1, className, label }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<GarmentStage | null>(null)
  const [ok] = useState(webglAvailable)
  const [failed, setFailed] = useState(false)
  const [real, setReal] = useState(false)

  useEffect(() => {
    if (!ok || !host.current) return
    try {
      stage.current = new GarmentStage(host.current)
      stage.current.onModel = setReal
    } catch {
      setFailed(true)
    }
    return () => {
      stage.current?.dispose()
      stage.current = null
    }
  }, [ok])

  useEffect(() => {
    stage.current?.update({ product, color, art, accent, printScale })
  }, [product, color, art, version, accent, printScale])

  if (!ok || failed) {
    const src = art instanceof HTMLImageElement ? art.src : art?.toDataURL() ?? null
    return <TeeThumb product={product} color={color} image={src} className={className} label={label} />
  }
  const credit = real ? MODEL_CREDITS[product] : undefined
  return (
    <div className={cn('relative overflow-hidden', className)}>
      <div ref={host} role="img" aria-label={label ?? `Previzualizare 3D: ${product === 'tricou' ? 'tricou' : 'hanorac'}`}
        className="size-full cursor-grab active:cursor-grabbing" />
      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-white/75 p-1 text-xs font-semibold text-neutral-900 shadow-sm backdrop-blur">
        <button type="button" onClick={() => stage.current?.view('front')} className="rounded-full px-3 py-1.5 hover:bg-black/5">Față</button>
        <button type="button" onClick={() => stage.current?.view('back')} className="rounded-full px-3 py-1.5 hover:bg-black/5">Spate</button>
        <span className="flex items-center gap-1 whitespace-nowrap px-2 text-neutral-600"><RotateCcw className="size-3.5" aria-hidden /> trage ca să-l rotești</span>
      </div>
      {credit && (
        <p className="absolute top-2 right-3 text-[10px] text-neutral-600">
          Model 3D: <a href={credit.url} target="_blank" rel="noreferrer" className="underline">„{credit.title}”</a> de {credit.author}, {credit.license}
        </p>
      )}
    </div>
  )
}

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import { cn } from '../ui'
import './map.css'
import { FULL_CLASS, FullscreenButton, RotateHint, useMapFullscreen } from '../drum/fullscreen'

interface Props {
  label: string
  /** ce rămâne în mijloc la deschidere, în procente din lățime; cu a doua valoare, și din înălțime */
  focus: number | [number, number]
  /** lățimea sub care desenul nu se mai micșorează, ca pinii să rămână ușor de atins */
  minWidth: string
  /** se schimbă când harta trebuie adusă pe ecran, pe telefon; un text, ca aceeași rută recalculată să nu mute pagina */
  reveal?: string
  /** de câte ori e mărit desenul; fără `onZoom` nu apar butoanele */
  zoom?: number
  onZoom?: (zoom: number) => void
  children: ReactNode
  /** butonul „pe tot ecranul” (Robert); `landscape`: planul e lat, pe telefon se rotește orizontal */
  fullscreen?: { landscape?: boolean }
}

const ZOOMS = [1, 1.7, 2.8, 4.2]

/**
 * Cadrul hărților desenate. Pe telefon desenul e mai lat decât ecranul: marginile estompate și săgețile
 * arată că mai e hartă în stânga și în dreapta.
 */
export default function MapScroller({ label, focus, minWidth, reveal, zoom = 1, onZoom, children, fullscreen }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState({ left: false, right: false })

  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const left = el.scrollLeft > 4
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }))
    }
    const size = new ResizeObserver(measure)
    size.observe(el)
    el.addEventListener('scroll', measure, { passive: true })
    return () => {
      size.disconnect()
      el.removeEventListener('scroll', measure)
    }
  }, [zoom])

  const [x, y = 50] = typeof focus === 'number' ? [focus] : focus
  useEffect(() => {
    const el = box.current
    if (!el) return
    el.scrollLeft = (el.scrollWidth * x) / 100 - el.clientWidth / 2
    el.scrollTop = (el.scrollHeight * y) / 100 - el.clientHeight / 2
  }, [x, y])

  // la zoom, ce era în mijloc rămâne în mijloc; cadrul își păstrează înălțimea
  const middle = useRef<[number, number]>([0.5, 0.5])
  const [height, setHeight] = useState<number>()
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !onZoom) return
    el.scrollLeft = el.scrollWidth * middle.current[0] - el.clientWidth / 2
    el.scrollTop = el.scrollHeight * middle.current[1] - el.clientHeight / 2
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom])
  const step = (by: 1 | -1) => {
    const el = box.current
    const next = ZOOMS[ZOOMS.indexOf(zoom) + by]
    if (!el || !next) return
    middle.current = [(el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, (el.scrollTop + el.clientHeight / 2) / el.scrollHeight]
    if (zoom === 1) setHeight(el.clientHeight)
    if (next === 1) setHeight(undefined)
    onZoom?.(next)
  }

  // cu mouse-ul, harta se trage; pe telefon se derulează singură
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)

  useEffect(() => {
    if (reveal && window.matchMedia('(max-width: 1023px)').matches) box.current?.scrollIntoView({ block: 'nearest' })
  }, [reveal])

  const move = (direction: 1 | -1) => {
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    box.current?.scrollBy({ left: direction * box.current.clientWidth * 0.7, behavior: smooth ? 'smooth' : 'auto' })
  }

  // pe tot ecranul (Robert): harta acoperă pagina, cadrul ia toată înălțimea, iar la zoom 1 planul umple ecranul
  const fs = useMapFullscreen<HTMLDivElement>({ landscape: fullscreen?.landscape })
  const full = !!fullscreen && fs.full
  return (
    <div ref={fs.ref} className={cn('relative overflow-hidden', full ? cn(FULL_CLASS, 'flex flex-col') : 'rounded-3xl border border-line')}>
      <div
        ref={box}
        role="group"
        aria-label={label}
        style={full ? undefined : { height }}
        onPointerDown={(e) => { if (e.pointerType === 'mouse' && e.button === 0 && box.current) drag.current = { x: e.clientX, y: e.clientY, left: box.current.scrollLeft, top: box.current.scrollTop, moved: false } }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !box.current) return
          if (!(e.buttons & 1)) { drag.current = null; return }
          if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) d.moved = true
          if (d.moved) box.current.scrollTo(d.left - e.clientX + d.x, d.top - e.clientY + d.y)
        }}
        onClickCapture={(e) => { if (drag.current?.moved) e.stopPropagation(); drag.current = null }}
        onDragStart={(e) => e.preventDefault()}
        className={cn('scroll-mt-20 scroll-mb-20 overflow-auto select-none [scrollbar-width:none]', full && 'min-h-0 flex-1', zoom > 1 && 'cursor-grab active:cursor-grabbing')}
      >
        <div className={zoom === 1 && !full ? minWidth : undefined}
          style={zoom > 1 ? { width: `max(${zoom * 100}%, ${zoom * 760}px)` } : full ? { width: 'max(100%, calc(100dvh * 1.5625))' } : undefined}>
          <div className="relative isolate aspect-[1000/640] overflow-hidden">{children}</div>
        </div>
      </div>
      {more.left && <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-linear-to-r from-canvas to-transparent" />}
      {more.right && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-canvas to-transparent" />}
      {fullscreen && fs.rotate && <RotateHint />}
      {(onZoom || fullscreen) && (
        <div className="absolute right-3 top-3 z-10 flex flex-col gap-2">
          {fullscreen && <FullscreenButton full={full} onClick={fs.toggle} />}
          {onZoom && <>
          <Arrow label="Apropie harta" disabled={zoom === ZOOMS[ZOOMS.length - 1]} onClick={() => step(1)}><Plus aria-hidden className="size-5" /></Arrow>
          <Arrow label="Depărtează harta" disabled={zoom === 1} onClick={() => step(-1)}><Minus aria-hidden className="size-5" /></Arrow>
          </>}
        </div>
      )}
      {(more.left || more.right) && zoom === 1 && (
        <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-2">
          <Arrow label="Mută harta spre stânga" disabled={!more.left} onClick={() => move(-1)}><ChevronLeft aria-hidden className="size-6" /></Arrow>
          <Arrow label="Mută harta spre dreapta" disabled={!more.right} onClick={() => move(1)}><ChevronRight aria-hidden className="size-6" /></Arrow>
        </div>
      )}
    </div>
  )
}

function Arrow({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-full bg-canvas/85 text-ink ring-1 ring-line-strong ring-inset disabled:opacity-40"
    >
      {children}
    </button>
  )
}

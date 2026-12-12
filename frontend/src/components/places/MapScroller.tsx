import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../ui'
import './map.css'

interface Props {
  label: string
  /** ce rămâne în mijloc la deschidere, în procente din lățime */
  focus: number
  /** lățimea sub care desenul nu se mai micșorează, ca pinii să rămână ușor de atins */
  minWidth: string
  /** se schimbă când harta trebuie adusă pe ecran, pe telefon */
  reveal?: unknown
  children: ReactNode
}

/**
 * Cadrul hărților desenate. Pe telefon desenul e mai lat decât ecranul: marginile estompate și săgețile
 * arată că mai e hartă în stânga și în dreapta.
 */
export default function MapScroller({ label, focus, minWidth, reveal, children }: Props) {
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
  }, [])

  useEffect(() => {
    const el = box.current
    if (el) el.scrollLeft = (el.scrollWidth * focus) / 100 - el.clientWidth / 2
  }, [focus])

  useEffect(() => {
    if (reveal && window.matchMedia('(max-width: 1023px)').matches) box.current?.scrollIntoView({ block: 'nearest' })
  }, [reveal])

  const move = (direction: 1 | -1) => {
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    box.current?.scrollBy({ left: direction * box.current.clientWidth * 0.7, behavior: smooth ? 'smooth' : 'auto' })
  }

  return (
    <div className="relative overflow-hidden rounded-3xl border border-line">
      <div ref={box} role="group" aria-label={label} className="scroll-mt-20 scroll-mb-20 overflow-x-auto [scrollbar-width:none]">
        <div className={cn('relative isolate aspect-[1000/640] overflow-hidden', minWidth)}>{children}</div>
      </div>
      {more.left && <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-linear-to-r from-canvas to-transparent" />}
      {more.right && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-canvas to-transparent" />}
      {(more.left || more.right) && (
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

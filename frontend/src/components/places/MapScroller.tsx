import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../ui'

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
 * Cadrul hărților desenate. Pe telefon desenul e mai lat decât ecranul: săgețile din colț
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
    <div className="relative overflow-hidden rounded-[28px] bg-surface">
      <div ref={box} role="group" aria-label={label} className="scroll-mt-20 scroll-mb-20 overflow-x-auto [scrollbar-width:none]">
        <div className={cn('relative isolate aspect-[1000/640] overflow-hidden', minWidth)}>{children}</div>
      </div>
      {(more.left || more.right) && (
        <div className="absolute right-3 bottom-3 flex gap-1 rounded-full bg-canvas/85 p-1 shadow-[0_6px_20px_rgba(0,0,0,.5)] ring-1 ring-white/10 backdrop-blur-md">
          <Arrow label="Mută harta spre stânga" disabled={!more.left} onClick={() => move(-1)}><ChevronLeft aria-hidden className="size-5" /></Arrow>
          <Arrow label="Mută harta spre dreapta" disabled={!more.right} onClick={() => move(1)}><ChevronRight aria-hidden className="size-5" /></Arrow>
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
      className="grid size-10 place-items-center rounded-full text-ink hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  )
}

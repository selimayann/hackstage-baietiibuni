// Owner: Robert. Bandă orizontală cu scroll și butoane ‹ ›, pentru carduri.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, type ReactNode } from 'react'

export default function HScroller({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const go = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' })
  const btn = 'grid h-11 w-11 place-items-center rounded-full border border-white/25 text-white hover:bg-white hover:text-slate-950'
  return (
    <div className="relative">
      <div className="mb-4 flex justify-end gap-2">
        <button type="button" className={btn} onClick={() => go(-1)} aria-label={`${label}: înapoi`}><ChevronLeft size={20} /></button>
        <button type="button" className={btn} onClick={() => go(1)} aria-label={`${label}: înainte`}><ChevronRight size={20} /></button>
      </div>
      <div ref={ref} role="region" aria-label={label} tabIndex={0}
        className="-mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth px-4 pb-4 [scrollbar-width:none] focus:outline-none [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
    </div>
  )
}

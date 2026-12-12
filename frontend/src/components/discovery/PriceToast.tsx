// Owner: Robert. Notificare discretă în colț: prețul de bază crește la următorul val (date reale din API).
// Apare după ce omul derulează puțin, o singură dată pe sesiune, și se închide cu ✕ sau Esc.
import { ArrowRight, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { EventDetail } from '../../api/types'
import { formatRon, relativeDays } from './format'
import './motion.css'

const KEY = 'valuri-toast-inchis'

export default function PriceToast({ event }: { event: EventDetail }) {
  const [show, setShow] = useState(false)
  const [closed, setClosed] = useState(() => sessionStorage.getItem(KEY) === '1')

  // produsul cel mai ieftin care are un val următor anunțat
  const p = event.products
    .filter((x) => !x.sold_out && x.wave?.next_price && x.wave.next_starts_at && new Date(x.wave.next_starts_at).getTime() > Date.now())
    .sort((a, b) => a.price_total - b.price_total)[0]

  useEffect(() => {
    if (closed || !p) return
    const onScroll = () => window.scrollY > window.innerHeight * 0.8 && setShow(true)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [closed, p])

  useEffect(() => {
    if (!show) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const close = () => {
    sessionStorage.setItem(KEY, '1')
    setClosed(true)
  }

  if (!p?.wave || !show || closed) return null
  return (
    <aside aria-label="Prețul crește în curând" className="v-toast fixed bottom-[calc(var(--bottom-nav-h)+1rem)] left-4 right-24 z-40 max-w-sm rounded-2xl border border-line-strong bg-raised/95 p-4 pr-11 shadow-2xl backdrop-blur sm:right-auto">
      <button type="button" onClick={close} aria-label="Închide notificarea" className="absolute right-2 top-2 grid size-8 place-items-center rounded-full text-muted hover:bg-subtle hover:text-ink">
        <X size={16} aria-hidden="true" />
      </button>
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-price">
        <span className="v-ping" aria-hidden="true" /> {p.wave.current} · în vânzare acum
      </p>
      <p className="mt-2 font-black uppercase leading-tight">{event.title}</p>
      <p className="mt-1 text-sm text-muted">
        {p.name}: prețul de bază crește la <strong className="text-ink">{formatRon(p.wave.next_price!)}</strong> {relativeDays(p.wave.next_starts_at!)}.
      </p>
      <Link to={`/eveniment/${event.slug}?bilete=1`} onClick={close}
        className="mt-3 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-4 py-2 text-sm font-black uppercase tracking-wide text-on-primary hover:bg-primary-hover">
        Ia bilet la {formatRon(p.price_total)} <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </aside>
  )
}

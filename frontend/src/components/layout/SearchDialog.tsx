// Owner: Denis. Căutarea din header (issue #51): iconiță pe orice pagină, panou peste pagină.
// Folosește SearchBar-ul lui Robert neschimbat (sugestii live pentru evenimente și artiști).
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Dialog } from '../ui'
import SearchBar from '../discovery/SearchBar'

const QUICK = [
  { to: '/evenimente', label: 'Toate evenimentele' },
  { to: '/calendar', label: 'Calendar' },
  { to: '/harta', label: 'Hartă' },
  { to: '/cazare', label: 'Cazare și camping' },
]

export default function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)

  // <dialog> pune focusul pe primul buton (Închide); noi îl vrem direct în câmpul de căutare.
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => box.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus(), 30)
    return () => window.clearTimeout(t)
  }, [open])

  return (
    <Dialog open={open} onClose={onClose} title="Caută" description="Evenimente, artiști sau locuri. Apasă Enter pentru toate rezultatele." size="sheet">
      {/* min-h: lista de sugestii e poziționată absolut și are nevoie de loc în panou. */}
      <div ref={box} className="min-h-[28rem]">
        <SearchBar />
        <nav aria-label="Scurtături" className="mt-8">
          <h3 className="text-xs font-bold tracking-[0.2em] text-muted uppercase">Sau mergi direct la</h3>
          <ul className="mt-3 flex flex-wrap gap-2">
            {QUICK.map((q) => (
              <li key={q.to}>
                <Link
                  to={q.to}
                  onClick={onClose}
                  className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-ink ring-1 ring-line-strong ring-inset hover:bg-subtle"
                >
                  {q.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="mt-8 hidden text-xs text-muted sm:block">
          Scurtătură: <kbd className="rounded bg-subtle px-1.5 py-0.5 font-mono text-ink">/</kbd> sau{' '}
          <kbd className="rounded bg-subtle px-1.5 py-0.5 font-mono text-ink">Ctrl K</kbd> de pe orice pagină.
        </p>
      </div>
    </Dialog>
  )
}

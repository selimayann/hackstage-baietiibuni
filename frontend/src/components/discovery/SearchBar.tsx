// Owner: Robert. Căutare rapidă (evenimente + artiști), cu rezultate într-un dropdown.
import { Mic2, Search, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatDate } from './format'
import { useDebounced, useSearch } from './useCatalog'

export default function SearchBar({ placeholder = 'Caută evenimente sau artiști…', className = '' }: { placeholder?: string; className?: string }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const debounced = useDebounced(q)
  const { data, loading } = useSearch(debounced)
  const nav = useNavigate()
  const id = useId()
  const box = useRef<HTMLDivElement>(null)

  const results = [
    ...(data?.events ?? []).slice(0, 5).map((e) => ({ key: 'e' + e.slug, to: `/eveniment/${e.slug}`, title: e.title, sub: `${formatDate(e.starts_at)} · ${e.location_name}`, artist: false })),
    ...(data?.artists ?? []).slice(0, 3).map((a) => ({ key: 'a' + a.slug, to: `/artist/${a.slug}`, title: a.name, sub: a.genres?.join(', ') ?? 'Artist', artist: true })),
  ]
  const show = open && debounced.trim().length >= 2

  const go = (to: string) => {
    setOpen(false)
    setQ('')
    nav(to)
  }

  return (
    <div
      ref={box}
      className={`relative ${className}`}
      onBlur={(e) => !box.current?.contains(e.relatedTarget as Node) && setOpen(false)}
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          if (q.trim()) go(`/evenimente?q=${encodeURIComponent(q.trim())}`)
        }}
      >
        <label htmlFor={id} className="sr-only">Căutare</label>
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          id={id}
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={show}
          aria-controls={`${id}-list`}
          className="w-full rounded-full border border-line-strong bg-raised py-2.5 pl-10 pr-9 text-sm text-ink shadow-sm placeholder:text-muted [&::-webkit-search-cancel-button]:hidden focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        {q && (
          <button type="button" onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink" aria-label="Șterge căutarea">
            <X size={16} />
          </button>
        )}
      </form>
      {show && (
        <ul id={`${id}-list`} role="listbox" aria-label="Rezultate" className="absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border border-line-strong bg-raised py-1 shadow-lg">
          {loading && <li role="option" aria-selected={false} aria-disabled="true" className="px-4 py-3 text-sm text-muted">Caut…</li>}
          {!loading && results.length === 0 && <li role="option" aria-selected={false} aria-disabled="true" className="px-4 py-3 text-sm text-muted">Niciun rezultat pentru „{debounced}”.</li>}
          {!loading && results.map((r) => (
            <li key={r.key} role="option" aria-selected={false}>
              <button type="button" onClick={() => go(r.to)} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-subtle focus:bg-subtle focus:outline-none">
                {r.artist ? <Mic2 size={16} className="text-link" aria-hidden="true" /> : <Search size={16} className="text-muted" aria-hidden="true" />}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-ink">{r.title}</span>
                  <span className="block truncate text-xs text-muted">{r.sub}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

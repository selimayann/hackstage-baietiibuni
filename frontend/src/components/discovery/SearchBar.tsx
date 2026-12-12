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
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          id={id}
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
          placeholder={placeholder}
          autoComplete="off"
          aria-expanded={show}
          aria-controls={`${id}-list`}
          className="w-full rounded-full border border-slate-300 bg-white py-2.5 pl-10 pr-9 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/30"
        />
        {q && (
          <button type="button" onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" aria-label="Șterge căutarea">
            <X size={16} />
          </button>
        )}
      </form>
      {show && (
        <ul id={`${id}-list`} className="absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white py-1 shadow-lg">
          {loading && <li className="px-4 py-3 text-sm text-slate-500">Caut…</li>}
          {!loading && results.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">Niciun rezultat pentru „{debounced}”.</li>}
          {!loading && results.map((r) => (
            <li key={r.key}>
              <button type="button" onClick={() => go(r.to)} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-slate-50 focus:bg-slate-50 focus:outline-none">
                {r.artist ? <Mic2 size={16} className="text-purple-600" aria-hidden="true" /> : <Search size={16} className="text-slate-400" aria-hidden="true" />}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-900">{r.title}</span>
                  <span className="block truncate text-xs text-slate-500">{r.sub}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

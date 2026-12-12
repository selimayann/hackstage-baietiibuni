// Owner: Robert. Banda „De la artiștii tăi” de pe Acasă: ultimele postări ale artiștilor urmăriți.
// Fără cont sau fără urmăriri nu apare nimic, ca Acasă să rămână la fel pentru vizitatori.
import { ArrowRight, Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getFeed } from '../../api/client'
import type { Post } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { POST_KIND, fromNow, useLoad } from './useCommunity'

export default function FromYourArtists({ className = '' }: { className?: string }) {
  const { user } = useAuth()
  const feed = useLoad<Post[]>(user ? () => getFeed() : null, [user?.id])
  const posts = (feed.data ?? []).slice(0, 3)
  if (!user || posts.length === 0) return null
  return (
    <section aria-labelledby="de-la-artisti" className={`mx-auto max-w-7xl px-4 ${className}`}>
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 id="de-la-artisti" className="text-3xl font-black uppercase tracking-tight sm:text-4xl">De la artiștii tăi</h2>
        <Link to="/comunitate" className="flex shrink-0 items-center gap-1 text-sm font-bold text-link">Toate <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      <ul className="grid gap-4 md:grid-cols-3">
        {posts.map((p) => (
          <li key={p.id} className="min-w-0">
            <Link to={`/artist/${p.artist_slug}`} className="flex h-full flex-col rounded-2xl border border-line bg-surface p-5 hover:border-primary">
              <span className="text-xs font-bold uppercase tracking-wider text-price">{POST_KIND[p.kind] ?? p.kind}</span>
              <span className="mt-1 line-clamp-2 text-lg font-black leading-tight">{p.title}</span>
              {p.locked ? (
                <span className="mt-2 flex items-center gap-1.5 text-sm text-muted"><Lock size={14} aria-hidden="true" /> Doar pentru abonați, deocamdată</span>
              ) : (
                <span className="mt-2 line-clamp-2 text-sm text-muted">{p.body}</span>
              )}
              <span className="mt-auto pt-3 text-xs text-muted"><strong className="text-ink">{p.artist_name}</strong> · {fromNow(p.published_at)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

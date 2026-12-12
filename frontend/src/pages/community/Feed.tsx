// Owner: Robert. Task: docs/team/robert.md, „WAVEZ” P1 (4). Feed-ul: postările artiștilor urmăriți, cele mai noi primele.
// Fără cont sau fără urmăriri: artiștii recomandați (cei cu hub, luați din calendarul unic).
import { ArrowRight, Users } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { getFeed, getTour } from '../../api/client'
import type { Post, TourDate } from '../../api/types'
import PostCard from '../../components/community/PostCard'
import { loginLink, useLoad } from '../../components/community/useCommunity'
import PosterArt from '../../components/discovery/PosterArt'
import { ErrorView, Loading } from '../../components/discovery/StateViews'
import { useAuth } from '../../state/AuthContext'

export default function Feed() {
  const { user, loading: authLoading } = useAuth()
  const feed = useLoad<Post[]>(user ? () => getFeed() : null, [user?.id])
  const tour = useLoad<TourDate[]>(() => getTour(), [])

  // artiștii cu hub: cei care au concerte în alte orașe (au pagină de comunitate completă)
  const recommended = useMemo(() => {
    const m = new Map<string, { slug: string; name: string; cities: Set<string> }>()
    for (const t of tour.data ?? []) {
      if (t.event_slug) continue
      const a = m.get(t.artist_slug) ?? { slug: t.artist_slug, name: t.artist_name, cities: new Set<string>() }
      a.cities.add(t.city)
      m.set(t.artist_slug, a)
    }
    return [...m.values()]
  }, [tour.data])

  const posts = feed.data ?? []
  const followed = new Set(posts.map((p) => p.artist_slug))

  return (
    <div className="min-h-full bg-canvas text-ink">
      <section className="mx-auto max-w-3xl px-4 py-12">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-price">Comunitate</p>
        <h1 className="text-5xl font-black uppercase leading-none tracking-tighter sm:text-7xl">De la artiștii tăi</h1>
        <p className="mt-3 text-lg text-muted">Noutăți, sneak peek-uri în premieră și listening party-uri, direct de la artiștii pe care îi urmărești.</p>

        <div className="mt-10">
          {authLoading || (user && feed.loading) ? (
            <Loading />
          ) : !user ? (
            <div className="rounded-2xl border border-line bg-surface p-6">
              <p className="text-lg font-bold">Intră în cont ca să-ți urmărești artiștii.</p>
              <p className="mt-1 text-muted">Primești postările lor aici, în ordinea în care apar.</p>
              <Link to={loginLink()} className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-black uppercase tracking-wide text-on-primary hover:bg-primary-hover">
                Intră în cont <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          ) : feed.error ? (
            <ErrorView message={feed.error} />
          ) : posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong p-6 text-center">
              <Users className="mx-auto mb-2 text-muted" size={28} aria-hidden="true" />
              <p className="text-lg font-bold">{feed.missing ? 'Comunitatea pornește în curând.' : 'Încă nu urmărești pe nimeni.'}</p>
              <p className="mt-1 text-muted">Începe cu unul dintre artiștii de mai jos.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((p) => (
                <PostCard key={p.id} post={p} showArtist
                  onChange={(np) => feed.set((list) => list.map((x) => (x.id === np.id ? np : x)))} />
              ))}
            </div>
          )}
        </div>

        {recommended.length > 0 && (
          <section aria-labelledby="recomandati" className="mt-16">
            <h2 id="recomandati" className="mb-4 text-3xl font-black uppercase tracking-tight">{followed.size ? 'Mai descoperă' : 'Artiști de urmărit'}</h2>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {recommended.filter((a) => !followed.has(a.slug)).map((a) => (
                <li key={a.slug} className="min-w-0">
                  <Link to={`/artist/${a.slug}`} className="group flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 hover:border-primary">
                    <span className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-full text-xl font-black" aria-hidden="true">
                      <PosterArt seed={a.slug} className="absolute inset-0 h-full w-full" /><span className="relative">{a.name[0]}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-lg font-black uppercase group-hover:text-price">{a.name}</span>
                      <span className="block truncate text-sm text-muted">În turneu: {[...a.cities].slice(0, 3).join(', ')}</span>
                    </span>
                    <ArrowRight size={18} aria-hidden="true" className="ml-auto shrink-0 text-muted group-hover:text-price" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>
    </div>
  )
}

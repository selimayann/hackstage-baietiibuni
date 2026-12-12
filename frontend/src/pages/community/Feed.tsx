// Owner: Robert. Task: docs/team/robert.md, „WAVEZ” P1 (4). Feed-ul: postările artiștilor urmăriți, cele mai noi primele.
// Sus, pentru oricine: artiștii cu hub, cu Urmărește și Abonează-te (#106); apoi „Abonamentele mele” și noutățile.
import { ArrowRight, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getFeed } from '../../api/client'
import type { Post } from '../../api/types'
import HubArtists from '../../components/community/HubArtists'
import { useHubs } from '../../components/community/hubs'
import MySubscriptions from '../../components/community/MySubscriptions'
import PostCard from '../../components/community/PostCard'
import { loginLink, useLoad } from '../../components/community/useCommunity'
import { ErrorView, Loading } from '../../components/discovery/StateViews'
import { useAuth } from '../../state/AuthContext'
import '../../components/discovery/type.css'

export default function Feed() {
  const { user, loading: authLoading } = useAuth()
  const feed = useLoad<Post[]>(user ? () => getFeed() : null, [user?.id])
  const hubs = useHubs()

  const posts = feed.data ?? []

  return (
    <div className="wz min-h-full bg-canvas text-ink">
      <section className="mx-auto max-w-3xl px-4 py-12">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-price">Comunitate</p>
        <h1 className="text-5xl font-extrabold leading-none tracking-tight sm:text-7xl">De la artiștii tăi</h1>
        <p className="mt-3 text-lg text-muted">Noutăți, sneak peek-uri în premieră și listening party-uri, direct de la artiștii pe care îi urmărești.</p>

        {/* sus, pentru oricine: de aici se urmărește și se abonează direct (#106) */}
        <HubArtists className="mt-10" narrow hubs={hubs} onChange={feed.reload} title="Artiștii de pe WAVEZ" intro="Urmărește-i ca să le vezi postările aici. Abonează-te ca să asculți primul piesele noi." />
        {hubs.data && <MySubscriptions hubs={hubs.data} onChanged={() => { hubs.reload(); feed.reload() }} />}

        <h2 className="mt-14 text-3xl font-extrabold tracking-tight">Noutăți</h2>
        <div className="mt-4">
          {authLoading || (user && feed.loading) ? (
            <Loading />
          ) : !user ? (
            <div className="rounded-2xl border border-line bg-surface p-6">
              <p className="text-lg font-bold">Intră în cont ca să-ți urmărești artiștii.</p>
              <p className="mt-1 text-muted">Primești postările lor aici, în ordinea în care apar.</p>
              <Link to={loginLink()} className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-on-primary hover:bg-primary-hover">
                Intră în cont <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          ) : feed.error ? (
            <ErrorView message={feed.error} />
          ) : posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line-strong p-6 text-center">
              <Users className="mx-auto mb-2 text-muted" size={28} aria-hidden="true" />
              <p className="text-lg font-bold">{feed.missing ? 'Comunitatea pornește în curând.' : 'Încă nu urmărești pe nimeni.'}</p>
              <p className="mt-1 text-muted">Urmărește unul dintre artiștii de mai sus și postările lui apar aici.</p>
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

      </section>
    </div>
  )
}

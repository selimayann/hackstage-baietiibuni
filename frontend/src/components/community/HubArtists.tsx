// Owner: Robert. Banda „Artiștii de pe WAVEZ” (#106): cei cu hub, cu Urmărește și Abonează-te direct pe card,
// ca abonarea să se găsească din Comunitate și din Acasă, nu doar de pe pagina artistului.
import { ArrowRight, Check, Sparkles, UserCheck, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { followArtist, unfollowArtist } from '../../api/client'
import type { ArtistHub } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { toast } from '../ui/Toast'
import PosterArt from '../discovery/PosterArt'
import SubscribeDialog from './SubscribeDialog'
import { useHubs } from './hubs'
import { compact, loginLink, type Loaded } from './useCommunity'

export default function HubArtists({ title = 'Artiștii de pe WAVEZ', intro, className = '', hubs: shared, onChange, narrow = false }: {
  title?: string
  /** într-o coloană îngustă (Comunitate): două carduri pe rând, nu patru */
  narrow?: boolean
  intro?: string
  className?: string
  /** aceleași date ca restul paginii (Comunitate), ca să nu le cerem de două ori */
  hubs?: Loaded<ArtistHub[]>
  /** după urmărire sau abonare (de exemplu, feed-ul se reîncarcă) */
  onChange?: () => void
}) {
  const own = useHubs(!shared)
  const hubs = shared ?? own
  if (!hubs.data?.length) return null
  return (
    <section aria-labelledby="artisti-wavez" className={className}>
      <h2 id="artisti-wavez" className="text-4xl sm:text-5xl">{title}</h2>
      {intro && <p className="mt-1 text-muted">{intro}</p>}
      <ul className={`mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 ${narrow ? '' : 'lg:grid-cols-4'}`}>
        {hubs.data.map((h) => (
          <li key={h.artist.slug} className="min-w-0">
            <ArtistCard hub={h} onChange={(n) => { hubs.set((l) => l.map((x) => (x.artist.slug === n.artist.slug ? n : x))); onChange?.() }} onReload={hubs.reload} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function ArtistCard({ hub, onChange, onReload }: { hub: ArtistHub; onChange: (h: ArtistHub) => void; onReload: () => void }) {
  const { user } = useAuth()
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [sub, setSub] = useState(false)
  const a = hub.artist
  const premiere = hub.posts.find((p) => p.locked)

  const follow = async () => {
    if (!user) return nav(loginLink())
    setBusy(true)
    try {
      const r = hub.following ? await unfollowArtist(a.slug) : await followArtist(a.slug)
      const pts = (r as { points_awarded?: number }).points_awarded ?? 0
      if (pts > 0) toast({ title: `+${pts} puncte`, body: 'Pentru că urmărești un artist nou.', action: { to: '/puncte', label: 'Vezi punctele' }, tone: 'success' })
      onChange({ ...hub, ...r })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full flex-col rounded-2xl border border-line bg-surface p-4">
      <Link to={`/artist/${a.slug}`} className="group flex items-center gap-3">
        <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-full text-xl font-black" aria-hidden="true">
          <PosterArt seed={a.slug} className="absolute inset-0 h-full w-full" /><span className="relative">{a.name[0]}</span>
        </span>
        <span className="min-w-0">
          <span className="block truncate text-lg font-extrabold tracking-tight group-hover:text-price">{a.name}</span>
          <span className="block text-sm text-muted">{compact(hub.followers)} urmăritori</span>
        </span>
      </Link>
      <p className="mt-3 line-clamp-2 text-sm text-muted">
        {premiere ? <>În premieră pentru abonați: <strong className="text-ink">{premiere.title}</strong></> : a.bio}
      </p>
      <div className="mt-auto grid grid-cols-1 gap-2 pt-4 min-[420px]:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <button type="button" onClick={follow} disabled={busy} aria-pressed={hub.following}
          className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-semibold disabled:opacity-60 ${hub.following ? 'border border-line-strong' : 'bg-ink text-canvas hover:bg-primary'}`}>
          {hub.following ? <><UserCheck size={15} aria-hidden="true" /> Urmărești</> : <><UserPlus size={15} aria-hidden="true" /> Urmărește</>}
          <span className="sr-only"> pe {a.name}</span>
        </button>
        {hub.subscribed ? (
          <Link to={`/artist/${a.slug}`} className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary/15 px-3 text-xs font-bold text-price">
            <Check size={15} aria-hidden="true" /> Abonat <ArrowRight size={14} aria-hidden="true" />
          </Link>
        ) : (
          <button type="button" onClick={() => (user ? setSub(true) : nav(loginLink()))}
            className="flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-3 text-sm font-semibold text-on-primary hover:bg-primary-hover">
            <Sparkles size={15} aria-hidden="true" /> Abonează-te<span className="sr-only"> la {a.name}</span>
          </button>
        )}
      </div>
      {sub && (
        <SubscribeDialog open onClose={() => setSub(false)} artistSlug={a.slug} artistName={a.name} tiers={hub.tiers}
          onDone={() => { onReload(); nav(`/artist/${a.slug}?abonat=1`) }} />
      )}
    </div>
  )
}

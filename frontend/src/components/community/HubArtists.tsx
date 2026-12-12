// Owner: Robert. Banda „Artiștii de pe WAVEZ” (#106): cei cu hub, cu Urmărește și Abonează-te direct pe card,
// ca abonarea să se găsească din Comunitate și din Acasă, nu doar de pe pagina artistului.
import { Check, Sparkles, UserCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { followArtist, unfollowArtist } from '../../api/client'
import type { ArtistHub } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { toast } from '../ui/Toast'
import { ArtistAvatar } from './Avatar'
import './community.css'
import SubscribeDialog from './SubscribeDialog'
import { useHubs } from './hubs'
import { compact, loginLink, type Loaded } from './useCommunity'

export default function HubArtists({ title = 'Artiști de urmărit', className = '', hubs: shared, onChange }: {
  title?: string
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
    <section aria-labelledby="artisti-wavez" className={`rounded-[28px] bg-surface p-5 ${className}`}>
      <h2 id="artisti-wavez" className="font-display text-xl font-bold tracking-tight">{title}</h2>
      <ul className="mt-3 space-y-1">
        {hubs.data.map((h) => (
          <li key={h.artist.slug}>
            <ArtistRow hub={h} onChange={(n) => { hubs.set((l) => l.map((x) => (x.artist.slug === n.artist.slug ? n : x))); onChange?.() }} onReload={hubs.reload} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Banda de sus, ca la story-uri: artiștii în cerc, cu inel colorat când au ceva în premieră. */
export function ArtistStories({ hubs, lead }: { hubs: ArtistHub[]; lead?: ReactNode }) {
  return (
    <ul className="cm-scroll -mx-[var(--m)] flex snap-x gap-4 overflow-x-auto px-[var(--m)] pb-1 sm:gap-5" aria-label="Artiștii de pe WAVEZ">
      {lead}
      {hubs.map((h) => {
        const fresh = h.posts.some((p) => p.locked) || h.posts.some((p) => Date.now() - new Date(p.published_at).getTime() < 3 * 864e5)
        return (
          <li key={h.artist.slug} className="snap-start">
            <Link to={`/artist/${h.artist.slug}`} className="group flex w-[76px] flex-col items-center gap-2 text-center sm:w-[88px]">
              <span className="relative grid size-[76px] place-items-center sm:size-[88px]">
                <span aria-hidden="true" className={`absolute inset-0 rounded-full ${fresh ? 'cm-ring-new cm-ring-spin' : h.following ? 'bg-primary' : 'bg-line-strong'}`} />
                <span aria-hidden="true" className="absolute inset-[3px] rounded-full bg-canvas" />
                <ArtistAvatar slug={h.artist.slug} name={h.artist.name} className="relative size-[66px] text-2xl transition-transform duration-200 group-hover:scale-105 group-active:scale-95 sm:size-[78px]" />
                {h.following && (
                  <span className="absolute right-0 bottom-0 grid size-6 place-items-center rounded-full border-[3px] border-canvas bg-primary text-on-primary" aria-hidden="true">
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className="w-full truncate text-[13px] font-medium text-muted group-hover:text-ink">{h.artist.name}</span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function ArtistRow({ hub, onChange, onReload }: { hub: ArtistHub; onChange: (h: ArtistHub) => void; onReload: () => void }) {
  const { user } = useAuth()
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [sub, setSub] = useState(false)
  const a = hub.artist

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
    <div className="flex items-center gap-3 py-1.5">
      <Link to={`/artist/${a.slug}`} className="group flex min-w-0 flex-1 items-center gap-3">
        <ArtistAvatar slug={a.slug} name={a.name} className="size-11 text-lg" />
        <span className="min-w-0">
          <span className="block truncate font-semibold group-hover:text-primary">{a.name}</span>
          <span className="block truncate text-[13px] text-faint">{compact(hub.followers)} fani{hub.subscribed ? ' · abonat' : ''}</span>
        </span>
      </Link>
      {!hub.subscribed && (
        <button type="button" onClick={() => (user ? setSub(true) : nav(loginLink()))} title="Abonează-te"
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-[background-color,color,transform] hover:bg-subtle hover:text-primary active:scale-90">
          <Sparkles size={17} aria-hidden="true" /><span className="sr-only">Abonează-te la {a.name}</span>
        </button>
      )}
      <button type="button" onClick={follow} disabled={busy} aria-pressed={hub.following}
        className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-[background-color,color,transform] duration-150 active:scale-95 disabled:opacity-60 ${hub.following ? 'bg-subtle text-muted hover:text-ink' : 'bg-primary text-on-primary hover:bg-primary-hover'}`}>
        {hub.following ? <><UserCheck size={15} aria-hidden="true" /> Urmărești</> : 'Urmărește'}
        <span className="sr-only"> pe {a.name}</span>
      </button>
      {sub && (
        <SubscribeDialog open onClose={() => setSub(false)} artistSlug={a.slug} artistName={a.name} tiers={hub.tiers}
          onDone={() => { onReload(); nav(`/artist/${a.slug}?abonat=1`) }} />
      )}
    </div>
  )
}

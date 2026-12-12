// Owner: Robert. „Abonamentele mele” (#106): ce abonamente am, cu nivelul și prețul simulat, și „Renunță”.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getMySubscriptions, unsubscribe } from '../../api/client'
import type { ArtistHub, Subscription } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { formatRon } from '../discovery/format'
import { toast } from '../ui/Toast'
import { ArtistAvatar } from './Avatar'
import { useLoad } from './useCommunity'

export default function MySubscriptions({ hubs, onChanged }: { hubs: ArtistHub[]; onChanged: () => void }) {
  const { user } = useAuth()
  const subs = useLoad<Subscription[]>(user ? () => getMySubscriptions() : null, [user?.id, hubs])
  const [busy, setBusy] = useState<string | null>(null)
  const active = (subs.data ?? []).filter((s) => s.active)
  if (!user || active.length === 0) return null

  const cancel = async (slug: string, name: string) => {
    if (!window.confirm(`Renunți la abonamentul la ${name}? Postările în premieră se vor bloca din nou.`)) return
    setBusy(slug)
    try {
      await unsubscribe(slug)
      subs.set((l) => l.filter((s) => s.artist_slug !== slug))
      toast({ title: `Nu mai ești abonat la ${name}`, body: 'Poți reveni oricând.' })
      onChanged()
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-labelledby="abonamentele-mele" className="rounded-[28px] bg-surface p-5">
      <h2 id="abonamentele-mele" className="font-display text-xl font-bold tracking-tight">Abonamentele mele</h2>
      <ul className="mt-3 space-y-1">
        {active.map((s) => {
          const h = hubs.find((x) => x.artist.slug === s.artist_slug)
          const tier = h?.tiers.find((t) => t.id === s.tier_id)
          const name = h?.artist.name ?? s.artist_slug
          return (
            <li key={s.artist_slug} className="flex items-center gap-3 py-1.5">
              <ArtistAvatar slug={s.artist_slug} name={name} className="size-11 text-lg" />
              <span className="min-w-0 flex-1">
                <Link to={`/artist/${s.artist_slug}`} className="block truncate font-semibold hover:text-primary">{name}</Link>
                <span className="block truncate text-[13px] text-faint">
                  {tier ? `${tier.name} · ${formatRon(tier.price_month)}/lună` : 'Abonat'}
                </span>
              </span>
              <button type="button" onClick={() => cancel(s.artist_slug, name)} disabled={busy === s.artist_slug}
                className="min-h-10 shrink-0 rounded-full px-3 text-[13px] font-semibold text-faint transition-colors hover:bg-danger-soft hover:text-danger disabled:opacity-60">
                {busy === s.artist_slug ? 'Se anulează…' : 'Renunță'}<span className="sr-only"> la {name}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// Owner: Robert. „Abonamentele mele” (#106): ce abonamente am, cu nivelul și prețul simulat, și „Renunță”.
import { Check } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getMySubscriptions, unsubscribe } from '../../api/client'
import type { ArtistHub, Subscription } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { formatRon } from '../discovery/format'
import { toast } from '../ui/Toast'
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
      toast({ title: `Nu mai ești abonat la ${name}`, body: 'Plata simulată s-a oprit. Poți reveni oricând.' })
      onChanged()
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-labelledby="abonamentele-mele" className="mt-12">
      <h2 id="abonamentele-mele" className="mb-4 text-3xl font-black uppercase tracking-tight">Abonamentele mele</h2>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {active.map((s) => {
          const h = hubs.find((x) => x.artist.slug === s.artist_slug)
          const tier = h?.tiers.find((t) => t.id === s.tier_id)
          const name = h?.artist.name ?? s.artist_slug
          return (
            <li key={s.artist_slug} className="flex flex-wrap items-center gap-3 p-4">
              <Check size={18} aria-hidden="true" className="text-success" />
              <span className="min-w-0 flex-1">
                <Link to={`/artist/${s.artist_slug}`} className="font-black uppercase hover:text-price">{name}</Link>
                <span className="block text-sm text-muted">
                  {tier ? `${tier.name} · ${formatRon(tier.price_month)} pe lună (simulat)` : 'Abonat'} · din {new Date(s.since).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' })}
                </span>
              </span>
              <button type="button" onClick={() => cancel(s.artist_slug, name)} disabled={busy === s.artist_slug}
                className="min-h-10 rounded-full border border-line-strong px-4 text-sm font-bold hover:border-danger hover:text-danger disabled:opacity-60">
                {busy === s.artist_slug ? 'Se anulează…' : 'Renunță'}<span className="sr-only"> la {name}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

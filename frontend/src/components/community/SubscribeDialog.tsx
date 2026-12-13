// Owner: Robert. Abonarea la un artist. E GRATUITĂ (Ayan, 13 dec): fără niveluri, fără preț și fără niciun pas de plată.
// Dialogul arată ce primesc abonații și confirmă. Cine nu e abonat nu are beneficiile.
import { Check } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { subscribe } from '../../api/client'
import type { SubscriptionTier } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { Dialog } from '../ui'
import { toast } from '../ui/Toast'
import { isMissing, loginLink } from './useCommunity'

export default function SubscribeDialog({ open, onClose, artistSlug, artistName, tiers, onDone }: {
  open: boolean
  onClose: () => void
  artistSlug: string
  artistName: string
  tiers: SubscriptionTier[]
  onDone: () => void
}) {
  const { user } = useAuth()
  const nav = useNavigate()
  const perks = tiers[0]?.perks ?? []
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const confirm = async () => {
    if (!user) return nav(loginLink())
    setBusy(true)
    setMsg(null)
    try {
      await subscribe(artistSlug)
      toast({ title: `Te-ai abonat la ${artistName}`, body: 'Postările în premieră sunt acum ale tale. +200 de puncte.', action: { to: '/puncte', label: 'Vezi punctele' }, tone: 'success' })
      onDone()
      onClose()
    } catch (e) {
      setMsg(isMissing(e) ? 'Abonările se pornesc în curând.' : e instanceof Error ? e.message : 'Abonarea n-a mers.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={`Abonează-te la ${artistName}`}
      description="E gratuit. Poți renunța oricând."
      footer={
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-full px-5 py-2.5 font-semibold text-muted hover:text-ink">Renunță</button>
          <button type="button" onClick={confirm} disabled={busy}
            className="rounded-full bg-primary px-6 py-2.5 font-black text-on-primary hover:bg-primary-hover disabled:opacity-60">
            {busy ? 'Se abonează…' : user ? 'Abonează-te gratuit' : 'Intră în cont ca să te abonezi'}
          </button>
        </div>
      }>
      <div className="rounded-2xl border border-primary bg-primary/10 p-4">
        <p className="flex items-center justify-between gap-3">
          <span className="text-lg font-black">Ce primești ca abonat</span>
          <span className="rounded-full bg-success/15 px-3 py-1 text-sm font-black text-success">Gratuit</span>
        </p>
        <ul className="mt-3 space-y-1.5 text-sm text-muted">
          {perks.map((p) => <li key={p} className="flex gap-1.5"><Check size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-success" />{p}</li>)}
        </ul>
        <p className="mt-3 text-[13px] text-faint">Beneficiile sunt doar pentru abonați.</p>
      </div>
      {msg && <p role="alert" className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">{msg}</p>}
    </Dialog>
  )
}

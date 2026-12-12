// Owner: Robert. Alegerea abonamentului la un artist. Plată SIMULATĂ: nu cerem și nu trimitem date de card.
// Rutele de abonare sunt ale lui Ayan (#61); până apar, dialogul spune clar că abonarea nu e încă pornită.
import { Check } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { subscribe } from '../../api/client'
import type { SubscriptionTier } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { formatRon } from '../discovery/format'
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
  const [tier, setTier] = useState(tiers[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const confirm = async () => {
    if (!user) return nav(loginLink())
    setBusy(true)
    setMsg(null)
    try {
      await subscribe(artistSlug, tier)
      toast({ title: `Te-ai abonat la ${artistName}`, body: 'Postările în premieră sunt acum ale tale. +200 de puncte.', action: { to: '/puncte', label: 'Vezi punctele' }, tone: 'success' })
      onDone()
      onClose()
    } catch (e) {
      setMsg(isMissing(e) ? 'Abonările se pornesc în curând: partea de plăți simulate e încă în lucru.' : e instanceof Error ? e.message : 'Abonarea n-a mers.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={`Abonează-te la ${artistName}`}
      description="Plată simulată: nu introduci date de card. Poți renunța oricând."
      footer={
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-full px-5 py-2.5 font-semibold text-muted hover:text-ink">Renunță</button>
          <button type="button" onClick={confirm} disabled={busy || !tier}
            className="rounded-full bg-primary px-6 py-2.5 font-black uppercase tracking-wide text-on-primary hover:bg-primary-hover disabled:opacity-60">
            {busy ? 'Se abonează…' : user ? 'Confirmă abonarea' : 'Intră în cont ca să te abonezi'}
          </button>
        </div>
      }>
      <fieldset>
        <legend className="sr-only">Alege nivelul</legend>
        <div className="space-y-3">
          {tiers.map((t) => (
            <label key={t.id} className={`block cursor-pointer rounded-2xl border p-4 transition ${tier === t.id ? 'border-primary bg-primary/10' : 'border-line hover:border-line-strong'}`}>
              <span className="flex items-start justify-between gap-3">
                <span className="flex items-center gap-3">
                  <input type="radio" name="tier" value={t.id} checked={tier === t.id} onChange={() => setTier(t.id)} className="size-4 accent-primary" />
                  <span className="text-lg font-black uppercase">{t.name}</span>
                </span>
                <span className="text-right"><span className="font-black text-price">{formatRon(t.price_month)}</span><span className="block text-xs text-muted">pe lună</span></span>
              </span>
              <ul className="mt-2 space-y-1 pl-7 text-sm text-muted">
                {t.perks.map((p) => <li key={p} className="flex gap-1.5"><Check size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-success" />{p}</li>)}
              </ul>
            </label>
          ))}
        </div>
      </fieldset>
      {msg && <p role="alert" className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">{msg}</p>}
    </Dialog>
  )
}

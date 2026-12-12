// Owner: Robert. Cardul de reducere primit de la Zirka (WAVEZ 2, task 4). Reducerea o hotărăște serverul, nu Zirka;
// cardul doar o arată: codul, procentul, până când e valabilă și „Pune-o în coș”.
import { Check, Copy, TicketPercent } from 'lucide-react'
import { useState } from 'react'
import { toast } from '../ui/Toast'

export interface DiscountOffer {
  code: string
  percent: number
  expires_at: string
  /** pe ce se aplică, pe înțelesul omului */
  label?: string
}

export default function DiscountCard({ offer, onApply }: { offer: DiscountOffer; /** pune reducerea în coș (Alex/Ayan); lipsă = încă nu se poate */ onApply?: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const until = new Date(offer.expires_at)
  const apply = async () => {
    if (!onApply) {
      void navigator.clipboard?.writeText(offer.code)
      toast({ title: 'Codul e copiat', body: 'Pune ceva în coș, apoi lipește codul la „Cod de reducere”.', action: { to: '/evenimente', label: 'Vezi biletele' } })
      return
    }
    setBusy(true)
    try {
      await onApply()
      setDone(true)
      toast({ title: `Reducerea de ${offer.percent}% e în coș`, action: { to: '/cos', label: 'Vezi coșul' }, tone: 'success' })
    } catch (e) {
      toast({ title: 'Reducerea n-a mers', body: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="hud-panel mx-auto mt-4 flex max-w-md items-center gap-4 p-4 text-left">
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[#fbbf24] text-[#020617]" aria-hidden="true"><TicketPercent size={28} /></span>
      <div className="min-w-0 flex-1">
        <p className="hud-label">Reducere de la Zirka</p>
        <p className="font-display text-3xl leading-none text-[#fbbf24]">−{offer.percent}%</p>
        {offer.label && <p className="mt-1 truncate text-sm">{offer.label}</p>}
        <p className="mt-1 text-xs text-muted">
          Cod <code className="font-bold tracking-widest text-[#67e8f9]">{offer.code}</code> · valabil până la {until.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
      <button type="button" onClick={apply} disabled={busy || done}
        className="flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-xs font-black uppercase text-on-primary hover:bg-primary-hover disabled:opacity-60">
        {done ? <><Check size={15} aria-hidden="true" /> În coș</> : onApply ? 'Pune-o în coș' : <><Copy size={14} aria-hidden="true" /> Copiază</>}
      </button>
    </div>
  )
}

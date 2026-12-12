// Owner: Alex. Cronometrul rezervării: apare doar când coșul are produse, cu o singură prelungire.
import { Clock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useCart } from '../../state/CartContext'
import { Button, cn } from '../ui'

function useSecondsLeft(expiresAt?: string | null): number | null {
  const target = expiresAt ? Date.parse(expiresAt) : null
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (target === null) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [target])
  return target === null ? null : Math.max(0, Math.round((target - now) / 1000))
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

export default function HoldTimer({ className = '' }: { className?: string }) {
  const { cart, extendHold, refresh, loading } = useCart()
  const left = useSecondsLeft(cart?.items.length ? cart.hold_expires_at : null)
  const [error, setError] = useState<string | null>(null)
  const refreshed = useRef(false)

  // La expirare, backend-ul golește coșul și pune mesajul în `warnings`.
  useEffect(() => {
    if (left === 0 && !refreshed.current) {
      refreshed.current = true
      void refresh()
    }
    if (left && left > 0) refreshed.current = false
  }, [left, refresh])

  if (left === null || !cart?.items.length) return null

  const tone =
    left <= 30 ? 'bg-danger-soft text-danger ring-danger/40' : left <= 120 ? 'bg-warning-soft text-warning ring-warning/40' : 'bg-surface text-ink ring-line'
  // Anunțăm cititorul de ecran doar la praguri, nu în fiecare secundă.
  const announce = left === 120 ? 'Mai ai 2 minute să finalizezi comanda.' : left === 30 ? 'Mai ai 30 de secunde.' : ''

  const onExtend = async () => {
    setError(null)
    try {
      await extendHold()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nu am putut prelungi rezervarea.')
    }
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 rounded-3xl px-5 py-3 ring-1 ring-inset', tone, className)}>
      <Clock className="size-5 shrink-0" aria-hidden />
      <p className="text-sm">
        Îți păstrăm produsele încă{' '}
        <strong className="font-mono text-lg tabular-nums" aria-label={`${Math.floor(left / 60)} minute și ${left % 60} secunde`}>
          {mmss(left)}
        </strong>
      </p>
      {cart.can_extend && (
        <Button variant="secondary" size="sm" onClick={onExtend} disabled={loading} className="ml-auto">
          Mai am nevoie de timp (+5 min)
        </Button>
      )}
      {error && (
        <p className="w-full text-sm font-medium text-danger" role="alert">
          {error}
        </p>
      )}
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
    </div>
  )
}

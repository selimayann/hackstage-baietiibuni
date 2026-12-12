// Owner: Denis. Părintele cere un cod (createFamilyInvite) și i-l dă copilului.
import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { createFamilyInvite } from '../../api/client'
import type { FamilyInvite } from '../../api/types'
import { Button, Dialog, Spinner } from '../ui'
import { toast } from '../ui/Toast'

function useCountdown(until: string | undefined) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!until) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [until])
  if (!until) return null
  const s = Math.max(0, Math.round((new Date(until).getTime() - now) / 1000))
  return { expired: s === 0, label: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
}

export default function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [invite, setInvite] = useState<FamilyInvite | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  const left = useCountdown(invite?.expires_at)

  const create = async () => {
    setBusy(true)
    setError(null)
    try {
      setInvite(await createFamilyInvite())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nu am putut crea codul.')
    } finally {
      setBusy(false)
    }
  }

  // Dialogul e montat din nou la fiecare deschidere (key), deci cerem un cod nou o singură dată.
  useEffect(() => {
    if (!open) return
    let alive = true
    createFamilyInvite()
      .then((i) => alive && setInvite(i))
      .catch((e) => alive && setError(e instanceof Error ? e.message : 'Nu am putut crea codul.'))
      .finally(() => alive && setBusy(false))
    return () => {
      alive = false
    }
  }, [open])

  const copy = async () => {
    if (!invite) return
    try {
      await navigator.clipboard.writeText(invite.code)
      toast({ tone: 'success', title: 'Cod copiat', duration: 2500 })
    } catch {
      /* fără clipboard: codul e oricum pe ecran */
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Adaugă copilul"
      description="Legătura se face doar cu acordul amândurora: tu primești un cod, copilul îl introduce în contul lui."
      footer={
        <Button variant="secondary" onClick={onClose}>
          Gata
        </Button>
      }
    >
      {busy && !invite ? (
        <Spinner label="Se creează codul" />
      ) : error ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-danger">{error}</p>
          <Button size="sm" onClick={create}>
            Încearcă din nou
          </Button>
        </div>
      ) : invite ? (
        <div>
          <p className="text-sm font-semibold text-muted">Codul pentru copil</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <output
              aria-label={`Codul: ${invite.code.split('').join(' ')}`}
              className="rounded-2xl bg-subtle px-5 py-3 font-mono text-4xl font-bold tracking-[0.3em] text-price tabular-nums"
            >
              {invite.code}
            </output>
            <Button variant="ghost" size="sm" onClick={copy} icon={<Copy aria-hidden="true" className="size-4" />}>
              Copiază
            </Button>
          </div>
          <p className="mt-2 text-sm text-muted" aria-live="polite">
            {left?.expired ? (
              <>
                Codul a expirat.{' '}
                <button type="button" className="link" onClick={create}>
                  Cere altul
                </button>
              </>
            ) : (
              <>Valabil încă {left?.label} minute.</>
            )}
          </p>
          <ol className="mt-6 flex list-decimal flex-col gap-1 pl-5 text-sm text-ink">
            <li>Copilul intră în contul lui WAVEZ, pe telefonul lui.</li>
            <li>Deschide „Familie” și introduce codul.</li>
            <li>Gata: cardul lui apare aici și primești notificări când trece pe la poartă.</li>
          </ol>
        </div>
      ) : null}
    </Dialog>
  )
}

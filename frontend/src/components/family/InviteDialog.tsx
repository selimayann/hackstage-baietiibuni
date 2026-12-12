// Owner: Denis. Părintele cere un cod (createFamilyInvite) și i-l dă copilului.
import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { createFamilyInvite } from '../../api/client'
import type { FamilyInvite } from '../../api/types'
import { Button, Dialog, Spinner } from '../ui'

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
      pending.current = createFamilyInvite()
      setInvite(await pending.current)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Nu am putut crea codul.')
    } finally {
      setBusy(false)
    }
  }

  // Dialogul e montat din nou la fiecare deschidere (key), deci cerem un cod nou o singură dată.
  // Serverul ține un singur cod activ pe părinte: o a doua cerere (de ex. efectul rulat de două ori
  // în modul strict) l-ar invalida pe cel afișat. De aceea refolosim aceeași cerere.
  const pending = useRef<Promise<FamilyInvite> | null>(null)
  useEffect(() => {
    if (!open) return
    let alive = true
    pending.current ??= createFamilyInvite()
    pending.current
      .then((i) => alive && setInvite(i))
      .catch((e) => alive && setError(e instanceof Error ? e.message : 'Nu am putut crea codul.'))
      .finally(() => alive && setBusy(false))
    return () => {
      alive = false
    }
  }, [open])

  // Confirmarea stă pe buton: dialogul e modal (top layer), deci un toast ar apărea sub el, nevăzut.
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(t)
  }, [copied])

  const copy = async () => {
    if (!invite) return
    try {
      await navigator.clipboard.writeText(invite.code)
      setCopied(true)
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
              className="rounded-card bg-subtle px-5 py-3 font-mono text-4xl font-bold tracking-[0.3em] text-price tabular-nums"
            >
              {invite.code}
            </output>
            <Button
              variant="ghost"
              size="sm"
              onClick={copy}
              icon={copied ? <Check aria-hidden="true" className="size-4 text-success" /> : <Copy aria-hidden="true" className="size-4" />}
            >
              {copied ? 'Copiat' : 'Copiază'}
            </Button>
            <span className="sr-only" aria-live="polite">
              {copied ? 'Codul a fost copiat.' : ''}
            </span>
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

// Owner: Denis. QR-ul viu al biletului, semnat de telefon (anti-copiere). Se pune pe pagina biletului în locul
// QR-ului fix:  <LiveTicketQR ticket={ticket} onChange={setTicket} fallback={<QRCodeSVG value={ticket.qr_payload} … />} />
// - bilet neactivat: arată QR-ul fix (fallback) și butonul „Activează pe telefonul ăsta”;
// - activat pe telefonul ăsta: QR-ul se semnează din nou la REFRESH_MS; o captură expiră în ~20 de secunde;
// - activat pe alt telefon: „Mută biletul pe telefonul ăsta” (serverul anunță proprietarul, cel mult 3 mutări).
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ShieldCheck, Smartphone } from 'lucide-react'
import { bindDeviceKey } from '../../api/client'
import type { Ticket } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { Button } from '../ui'
import { toast } from '../ui/Toast'
import { createDeviceKey, deviceKeysSupported, hasDeviceKey, signLivePayload } from './deviceKey'

const REFRESH_MS = 5000

interface Props {
  ticket: Ticket
  onChange?: (t: Ticket) => void
  /** QR-ul fix, pentru biletele neactivate */
  fallback?: ReactNode
  size?: number
}

export default function LiveTicketQR({ ticket, onChange, fallback, size = 280 }: Props) {
  const { user } = useAuth()
  const [local, setLocal] = useState<boolean | null>(null)
  const [payload, setPayload] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    hasDeviceKey(ticket.code).then((v) => alive && setLocal(v))
    return () => {
      alive = false
    }
  }, [ticket.code, ticket.device_bound])

  const live = !!ticket.device_bound && local === true && ticket.status === 'valid'

  useEffect(() => {
    if (!live) return
    let alive = true
    const sign = () => signLivePayload(ticket.code).then((p) => alive && (setPayload(p), setTick((t) => t + 1)))
    sign()
    const id = window.setInterval(sign, REFRESH_MS)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [live, ticket.code])

  const activate = useCallback(async () => {
    setBusy(true)
    try {
      const pub = await createDeviceKey(ticket.code)
      const t = await bindDeviceKey(ticket.code, pub)
      setLocal(true)
      onChange?.(t)
      toast({ tone: 'success', title: ticket.device_bound ? 'Biletul e acum pe telefonul ăsta.' : 'Biletul e activat pe telefonul ăsta.' })
    } catch (e) {
      toast({ tone: 'info', title: 'Nu am putut activa biletul', body: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(false)
    }
  }, [ticket.code, ticket.device_bound, onChange])

  if (live && payload) {
    return (
      <div className="flex flex-col items-center gap-3">
        <div className="rounded-2xl bg-white p-3">
          <QRCodeSVG value={payload} size={size} level="M" marginSize={1} className="h-auto w-full max-w-[min(80vw,420px)]" />
        </div>
        {/* bara se golește în 5 s, apoi codul se semnează din nou */}
        <div aria-hidden="true" className="h-1 w-40 overflow-hidden rounded-full bg-subtle">
          <div key={tick} className="h-full bg-success" style={{ animation: `wavez-qr-life ${REFRESH_MS}ms linear forwards` }} />
        </div>
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <ShieldCheck aria-hidden="true" className="size-4 text-success" />
          Cod viu, semnat de telefonul tău. O captură de ecran nu trece de poartă.
        </p>
        <style>{'@keyframes wavez-qr-life{from{width:100%}to{width:0}}'}</style>
      </div>
    )
  }

  // biletul dat unui copil îl activează doar copilul, pe telefonul lui (serverul refuză cumpărătorul)
  const holder = ticket.assigned_to != null ? ticket.assigned_to === user?.id : ticket.can_manage
  const canActivate = holder && ticket.status === 'valid' && deviceKeysSupported()
  return (
    <div className="flex flex-col items-center gap-3">
      {!ticket.device_bound && fallback}
      {ticket.device_bound && local === false && (
        <p className="max-w-sm text-center text-sm text-muted">
          Biletul e activat pe alt telefon. La poartă intră doar codul viu de pe telefonul acela.
        </p>
      )}
      {canActivate && local !== null && (
        <Button variant={ticket.device_bound ? 'secondary' : 'primary'} onClick={activate} loading={busy} icon={<Smartphone aria-hidden="true" className="size-4" />}>
          {ticket.device_bound ? 'Mută biletul pe telefonul ăsta' : 'Activează pe telefonul ăsta'}
        </Button>
      )}
      {canActivate && !ticket.device_bound && (
        <p className="max-w-sm text-center text-xs text-muted">
          După activare, biletul intră doar cu codul viu de pe acest telefon: nu poate fi copiat sau vândut ca poză.
        </p>
      )}
    </div>
  )
}

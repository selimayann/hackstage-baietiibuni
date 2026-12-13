// Owner: Alex. Task: docs/team/alex.md
// Biletul ca în portofel: QR mare, personalizare, check-in online, partajare și „mod poartă” pentru scanare.
import { ArrowUpCircle, CalendarPlus, Check, Info, Maximize2, Pencil, Share2, ShieldCheck, UserCheck, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { checkinTicket, getTicket, personalizeTicket, refundTicket, upgradeTicket } from '../../api/client'
import type { Ticket } from '../../api/types'
import StatusBadge from '../../components/checkout/StatusBadge'
import { formatDateTime, formatRon, formatValidOn, parseValidOn } from '../../components/checkout/format'
import { Button, Card, Dialog, ErrorState, Input, PageSpinner } from '../../components/ui'
import ResaleTicket from '../../components/wallet/ResaleTicket'
import { BRAND } from '../../brand'
import { useAuth } from '../../state/AuthContext'
import LiveTicketQR from '../../components/ticketkey/LiveTicketQR'

/** Fișier .ics de o zi, generat local, fără backend. */
function downloadIcs(t: Ticket) {
  const v = parseValidOn(t.valid_on)
  if (!v) return
  const d = v.from.replaceAll('-', '')
  const next = new Date(`${v.to}T00:00:00`)
  next.setDate(next.getDate() + 1)
  const end = `${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, '0')}${String(next.getDate()).padStart(2, '0')}`
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${BRAND.name}//bilete//RO`,
    'BEGIN:VEVENT',
    `UID:${t.code}@${BRAND.name.toLowerCase()}`,
    `DTSTART;VALUE=DATE:${d}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${t.event_title ?? t.product_name} (${BRAND.name})`,
    `DESCRIPTION:${t.product_name}. Biletul: ${location.origin}/bilet/${t.code}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `bilet-${t.code}.ics`
  a.click()
  URL.revokeObjectURL(url)
}

/** Ecran alb, QR uriaș, ecranul nu se stinge: pentru momentul de la intrare. */
function GateMode({ ticket, onClose }: { ticket: Ticket; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {})
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      void lock?.release().catch(() => {})
    }
  }, [onClose])

  return (
    <div role="dialog" aria-modal="true" aria-label="Biletul pentru scanare" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-slate-900">
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-full bg-slate-100 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-sky-600"
        aria-label="Închide"
      >
        <X />
      </button>
      <p className="text-center text-lg font-semibold">{ticket.event_title ?? ticket.product_name}</p>
      <div className="w-full max-w-[min(80vw,420px)] [&_svg]:h-auto [&_svg]:w-full">
        <LiveTicketQR ticket={ticket} size={320} fallback={<QRCodeSVG value={ticket.qr_payload} size={320} level="M" marginSize={2} />} />
      </div>
      <p className="text-2xl ">{ticket.code}</p>
      {ticket.holder_name && <p className="text-lg">{ticket.holder_name}</p>}
      <p className="text-sm text-slate-500">Mărește luminozitatea ecranului pentru o scanare rapidă.</p>
    </div>
  )
}

export default function TicketView() {
  const { user } = useAuth()
  const { code = '' } = useParams()
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | undefined>()
  const [confirmCheckin, setConfirmCheckin] = useState(false)
  const [confirm, setConfirm] = useState<'upgrade' | 'refund' | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [shared, setShared] = useState<string | null>(null)
  const [gate, setGate] = useState(false)
  const closeGate = useCallback(() => setGate(false), [])

  useEffect(() => {
    let alive = true
    getTicket(code)
      .then((t) => alive && setTicket(t))
      .catch((e) => alive && setLoadError(e instanceof Error ? e.message : 'Nu am găsit biletul.'))
    return () => {
      alive = false
    }
  }, [code])

  if (loadError)
    return (
      <section className="mx-auto max-w-md px-4 py-8">
        <ErrorState title="Nu am găsit biletul" error={loadError} />
        <div className="mt-4 text-center">
          <Button to="/biletele-mele" variant="secondary">
            Mergi la biletele mele
          </Button>
        </div>
      </section>
    )
  if (!ticket) return <PageSpinner label="Încărcăm biletul…" />

  const run = async (fn: () => Promise<Ticket>) => {
    setBusy(true)
    setActionError(null)
    try {
      setTicket(await fn())
      return true
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Acțiunea nu a reușit.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const onPersonalize = async (e: FormEvent) => {
    e.preventDefault()
    setNameError(undefined)
    const n = name.trim()
    if (n.length < 2) {
      setNameError('Scrie numele complet al titularului.')
      return
    }
    if (await run(() => personalizeTicket(ticket.code, n))) setEditing(false)
  }

  const onCheckin = async () => {
    if (await run(() => checkinTicket(ticket.code))) setConfirmCheckin(false)
  }

  const onUpgrade = async () => {
    const offer = ticket.upgrade
    if (offer && (await run(() => upgradeTicket(ticket.code, offer.to_sku)))) {
      setConfirm(null)
      setDone(`Gata, ai trecut la ${offer.to_name}. Codul biletului a rămas același.`)
    }
  }

  const onRefund = async () => {
    if (await run(() => refundTicket(ticket.code))) {
      setConfirm(null)
      setDone('Biletul e anulat, iar banii sunt în portofelul tău WAVEZ.')
    }
  }

  const onShare = async () => {
    const url = `${location.origin}/bilet/${ticket.code}`
    const title = `Bilet ${ticket.event_title ?? ticket.product_name}`
    try {
      if (navigator.share) {
        await navigator.share({ title, text: `${title}: biletul tău e aici`, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setShared('Link copiat. Trimite-l prietenului tău.')
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      setShared(`Copiază link-ul: ${url}`)
    }
  }

  const used = ticket.status !== 'valid'
  // false = biletul a fost deschis dintr-un link primit: se vede QR-ul, dar îl schimbă doar cumpărătorul.
  const canManage = ticket.can_manage !== false
  // `assigned_to` vine din PR-ul #87 (Ayan): biletul dat de un părinte copilului (issue #89)
  const givenToMe = user !== null && (ticket as Ticket & { assigned_to?: number | null }).assigned_to === user.id

  return (
    <section className="mx-auto max-w-md px-4 py-8">
      {gate && <GateMode ticket={ticket} onClose={closeGate} />}

      <article className="bg-waves overflow-hidden rounded-3xl text-ink shadow-[var(--shadow-card)] ring-1 ring-inset ring-line-strong" aria-labelledby="t-title">
        <header className="flex items-start justify-between gap-3 p-5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-primary">{BRAND.name}</p>
            <h1 id="t-title" className="text-3xl text-ink">
              {ticket.event_title ?? ticket.product_name}
            </h1>
            {ticket.event_title && <p className="text-sm text-muted">{ticket.product_name}</p>}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <StatusBadge status={ticket.status} />
            {ticket.insured && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                <ShieldCheck className="size-3.5" aria-hidden /> Asigurat
              </span>
            )}
          </div>
        </header>

        {/* QR-ul rămâne negru pe alb, ca să se poată scana. */}
        <div className="mx-5 flex flex-col items-center rounded-3xl bg-white p-5 text-slate-950">
          {/* QR-ul viu are propriul buton „Activează pe telefonul ăsta”, deci nu-l punem într-un alt buton */}
          <div className={used ? 'opacity-30' : undefined}>
            <LiveTicketQR ticket={ticket} onChange={setTicket} size={232} fallback={<QRCodeSVG value={ticket.qr_payload} size={232} level="M" />} />
          </div>
          <p className="mt-3 text-lg ">{ticket.code}</p>
          {used && ticket.checked_in_at && <p className="mt-1 text-sm text-slate-600">Scanat la {formatDateTime(ticket.checked_in_at)}</p>}
        </div>

        <dl className="grid grid-cols-2 gap-4 p-5 text-sm">
          <div>
            <dt className="text-muted">Valabil</dt>
            <dd className="font-semibold">{formatValidOn(ticket.valid_on) ?? 'Toate zilele evenimentului'}</dd>
          </div>
          <div>
            <dt className="text-muted">Titular</dt>
            <dd className="font-semibold">{ticket.holder_name ?? (ticket.can_personalize ? 'Nepersonalizat' : '—')}</dd>
          </div>
        </dl>
      </article>

      <div className="mt-5 space-y-3">
        {!used && (
          <Button size="lg" fullWidth onClick={() => setGate(true)} icon={<Maximize2 className="size-5" aria-hidden />}>
            Arată la intrare
          </Button>
        )}

        {canManage && ticket.can_personalize && !used && (
          <Card padding="sm" className="space-y-2 px-4">
            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                setName(ticket.holder_name ?? '')
                setNameError(undefined)
                setEditing(true)
              }}
              icon={<Pencil className="size-4" aria-hidden />}
            >
              {ticket.holder_name ? 'Schimbă titularul' : 'Personalizează biletul'}
            </Button>
            <p className="text-center text-xs text-muted">Poți schimba titularul până cu 24 de ore înainte de eveniment.</p>
          </Card>
        )}

        {ticket.upgrade && (
          <Button variant="secondary" fullWidth onClick={() => { setActionError(null); setConfirm('upgrade') }} icon={<ArrowUpCircle className="size-4" aria-hidden />}>
            Treci la {ticket.upgrade.to_name} · +{formatRon(ticket.upgrade.price_diff)}
          </Button>
        )}
        {done && (
          <p className="text-center text-sm font-medium text-success" role="status">
            {done}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" size="sm" className="min-h-11" onClick={onShare} aria-label="Trimite biletul unui prieten" icon={<Share2 className="size-4" aria-hidden />}>
            Trimite
          </Button>
          {parseValidOn(ticket.valid_on) ? (
            <Button variant="secondary" size="sm" className="min-h-11" onClick={() => downloadIcs(ticket)} aria-label="Adaugă în calendar" icon={<CalendarPlus className="size-4" aria-hidden />}>
              Calendar
            </Button>
          ) : (
            <Button variant="secondary" size="sm" className="min-h-11" to="/biletele-mele">
              Biletele mele
            </Button>
          )}
        </div>
        {shared && (
          <p className="break-all text-center text-sm text-success" role="status">
            {shared}
          </p>
        )}

        {!canManage && (
          <p className="flex gap-2 rounded-2xl bg-subtle p-4 text-sm text-muted">
            <Info className="mt-0.5 size-4 shrink-0 text-link" aria-hidden />
            {givenToMe
              ? 'Ți l-a dat un părinte. Îl arăți la intrare ca pe al tău; doar el îl poate schimba sau lua înapoi.'
              : 'Ai primit acest bilet printr-un link. Doar cumpărătorul îl poate personaliza sau poate face check-in online.'}
          </p>
        )}

        {canManage && !used && (
          <Button variant="ghost" fullWidth onClick={() => setConfirmCheckin(true)} icon={<UserCheck className="size-4" aria-hidden />}>
            Check-in online
          </Button>
        )}

        {canManage && !used && <ResaleTicket ticket={ticket} />}

        {ticket.refundable && (
          <Button variant="ghost" fullWidth onClick={() => { setActionError(null); setConfirm('refund') }} icon={<ShieldCheck className="size-4" aria-hidden />}>
            Nu mai pot veni, vreau banii înapoi
          </Button>
        )}

        {actionError && !editing && !confirmCheckin && !confirm && (
          <p className="text-center text-sm font-medium text-danger" role="alert">
            {actionError}
          </p>
        )}

        <p className="pt-2 text-center text-sm">
          <Link to="/biletele-mele" className="link">
            Toate biletele mele
          </Link>
        </p>
      </div>

      <Dialog
        open={editing}
        onClose={() => setEditing(false)}
        title="Personalizează biletul"
        description="Numele titularului, cum apare în actul de identitate. Îl verificăm la intrare."
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Renunță
            </Button>
            <Button type="submit" form="holder-form" loading={busy} icon={<Check className="size-4" aria-hidden />}>
              Salvează
            </Button>
          </>
        }
      >
        <form id="holder-form" onSubmit={onPersonalize} noValidate>
          <Input label="Numele titularului" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" autoFocus error={nameError ?? (editing ? actionError ?? undefined : undefined)} />
        </form>
      </Dialog>

      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === 'refund' ? 'Anulezi biletul?' : `Treci la ${ticket.upgrade?.to_name ?? 'categoria superioară'}?`}
        description={
          confirm === 'refund'
            ? 'Biletul nu mai poate fi folosit. Cât ai plătit pe el până acum, fără asigurare, intră în portofelul tău WAVEZ, iar ratele rămase pentru el se anulează. Punctele primite pentru bilet se iau înapoi.'
            : `Plătești doar diferența, ${formatRon(ticket.upgrade?.price_diff ?? 0)} (plată simulată). Codul biletului rămâne același.`
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Renunță
            </Button>
            <Button onClick={confirm === 'refund' ? onRefund : onUpgrade} loading={busy}>
              {confirm === 'refund' ? 'Anulează și dă-mi banii' : 'Plătește diferența'}
            </Button>
          </>
        }
      >
        {actionError && confirm && (
          <p className="text-sm font-medium text-danger" role="alert">
            {actionError}
          </p>
        )}
      </Dialog>

      <Dialog
        open={confirmCheckin}
        onClose={() => setConfirmCheckin(false)}
        title="Faci check-in acum?"
        description="Biletul va fi marcat ca folosit și nu mai poate fi transferat."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmCheckin(false)}>
              Nu încă
            </Button>
            <Button onClick={onCheckin} loading={busy}>
              Da, fac check-in
            </Button>
          </>
        }
      >
        {actionError && confirmCheckin && (
          <p className="text-sm font-medium text-danger" role="alert">
            {actionError}
          </p>
        )}
      </Dialog>
    </section>
  )
}

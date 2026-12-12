// Owner: Alex. Task: docs/team/alex.md
// Biletul ca în portofel: QR mare, personalizare, check-in online, partajare și „mod poartă” pentru scanare.
import { CalendarPlus, Check, Maximize2, Pencil, Share2, UserCheck, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { checkinTicket, getTicket, personalizeTicket } from '../../api/client'
import type { Ticket } from '../../api/types'
import StatusBadge from '../../components/checkout/StatusBadge'
import { formatDateTime, formatValidOn, parseValidOn } from '../../components/checkout/format'
import { ErrorView, Loading } from '../../components/discovery/StateViews'
import { BRAND } from '../../brand'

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
    <div role="dialog" aria-modal="true" aria-label="Biletul pentru scanare" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-white p-6 text-slate-900">
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-slate-100 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-sky-600"
        aria-label="Închide"
      >
        <X />
      </button>
      <p className="text-center text-lg font-semibold">{ticket.event_title ?? ticket.product_name}</p>
      <QRCodeSVG value={ticket.qr_payload} size={320} level="M" marginSize={2} className="h-auto w-full max-w-[min(80vw,420px)]" />
      <p className="font-mono text-2xl tracking-widest">{ticket.code}</p>
      {ticket.holder_name && <p className="text-lg">{ticket.holder_name}</p>}
      <p className="text-sm text-slate-500">Mărește luminozitatea ecranului pentru o scanare rapidă.</p>
    </div>
  )
}

export default function TicketView() {
  const { code = '' } = useParams()
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [confirmCheckin, setConfirmCheckin] = useState(false)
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
      <section className="mx-auto max-w-md px-4 py-6">
        <ErrorView message={loadError} />
        <Link to="/biletele-mele" className="mt-4 inline-block text-sky-800 underline">
          Mergi la biletele mele
        </Link>
      </section>
    )
  if (!ticket) return <Loading label="Încărcăm biletul…" />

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
    const n = name.trim()
    if (n.length < 2) {
      setActionError('Scrie numele complet al titularului.')
      return
    }
    if (await run(() => personalizeTicket(ticket.code, n))) setEditing(false)
  }

  const onCheckin = async () => {
    if (await run(() => checkinTicket(ticket.code))) setConfirmCheckin(false)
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
  const base =
    'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600'
  const btn = `${base} border-slate-300 bg-white hover:bg-slate-50`
  const primary = `${base} border-sky-700 bg-sky-700 text-white hover:bg-sky-800`
  const danger = `${base} border-amber-700 bg-amber-700 text-white hover:bg-amber-800`

  return (
    <section className="mx-auto max-w-md px-4 py-6">
      {gate && <GateMode ticket={ticket} onClose={closeGate} />}

      <article className="overflow-hidden rounded-3xl bg-gradient-to-br from-sky-800 to-indigo-900 text-white shadow-lg" aria-labelledby="t-title">
        <header className="flex items-start justify-between gap-3 p-5">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-widest text-sky-200">{BRAND.name}</p>
            <h1 id="t-title" className="text-xl font-bold leading-tight">
              {ticket.event_title ?? ticket.product_name}
            </h1>
            {ticket.event_title && <p className="text-sm text-sky-100">{ticket.product_name}</p>}
          </div>
          <StatusBadge status={ticket.status} />
        </header>

        <div className="mx-5 flex flex-col items-center rounded-2xl bg-white p-5 text-slate-900">
          <button
            type="button"
            onClick={() => setGate(true)}
            className={`rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 ${used ? 'opacity-30' : ''}`}
            aria-label="Deschide biletul pe tot ecranul pentru scanare"
          >
            <QRCodeSVG value={ticket.qr_payload} size={232} level="M" />
          </button>
          <p className="mt-3 font-mono text-lg tracking-widest">{ticket.code}</p>
          {used && ticket.checked_in_at && <p className="mt-1 text-sm text-slate-600">Scanat la {formatDateTime(ticket.checked_in_at)}</p>}
        </div>

        <dl className="grid grid-cols-2 gap-4 p-5 text-sm">
          <div>
            <dt className="text-sky-200">Valabil</dt>
            <dd className="font-medium">{formatValidOn(ticket.valid_on) ?? 'Toate zilele evenimentului'}</dd>
          </div>
          <div>
            <dt className="text-sky-200">Titular</dt>
            <dd className="font-medium">{ticket.holder_name ?? (ticket.can_personalize ? 'Nepersonalizat' : '—')}</dd>
          </div>
        </dl>
      </article>

      <div className="mt-4 space-y-3">
        {!used && (
          <button type="button" onClick={() => setGate(true)} className={`${primary} w-full`}>
            <Maximize2 size={18} aria-hidden /> Arată la intrare
          </button>
        )}

        {ticket.can_personalize && !used && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            {editing ? (
              <form onSubmit={onPersonalize} className="space-y-2">
                <label htmlFor="holder" className="block text-sm font-medium text-slate-700">
                  Numele titularului (cum apare în buletin)
                </label>
                <input
                  id="holder"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  autoFocus
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 focus:border-sky-600 focus:outline-2 focus:outline-sky-600/30"
                />
                <div className="flex gap-2">
                  <button type="submit" disabled={busy} className={`${primary} flex-1`}>
                    <Check size={16} aria-hidden /> Salvează
                  </button>
                  <button type="button" onClick={() => setEditing(false)} className={`${btn} flex-1`}>
                    Renunță
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setName(ticket.holder_name ?? '')
                  setEditing(true)
                }}
                className={`${btn} w-full`}
              >
                <Pencil size={16} aria-hidden /> {ticket.holder_name ? 'Schimbă titularul' : 'Personalizează biletul'}
              </button>
            )}
            <p className="mt-2 text-xs text-slate-500">Poți schimba titularul până cu 24 de ore înainte de eveniment.</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={onShare} className={btn}>
            <Share2 size={16} aria-hidden /> Trimite unui prieten
          </button>
          {parseValidOn(ticket.valid_on) ? (
            <button type="button" onClick={() => downloadIcs(ticket)} className={btn}>
              <CalendarPlus size={16} aria-hidden /> Adaugă în calendar
            </button>
          ) : (
            <Link to="/biletele-mele" className={btn}>
              Biletele mele
            </Link>
          )}
        </div>
        {shared && (
          <p className="break-all text-sm text-emerald-800" role="status">
            {shared}
          </p>
        )}

        {!used &&
          (confirmCheckin ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4" role="alertdialog" aria-labelledby="ci-q">
              <p id="ci-q" className="mb-3 text-sm text-amber-900">
                Faci check-in acum? Biletul va fi marcat ca folosit și nu mai poate fi transferat.
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={onCheckin} disabled={busy} autoFocus className={`${danger} flex-1`}>
                  Da, fac check-in
                </button>
                <button type="button" onClick={() => setConfirmCheckin(false)} className={`${btn} flex-1`}>
                  Nu încă
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmCheckin(true)} className={`${btn} w-full`}>
              <UserCheck size={16} aria-hidden /> Check-in online
            </button>
          ))}

        {actionError && (
          <p className="text-sm text-red-700" role="alert">
            {actionError}
          </p>
        )}

        <Link to="/biletele-mele" className="block pt-2 text-center text-sm text-sky-800 underline">
          Toate biletele mele
        </Link>
      </div>
    </section>
  )
}

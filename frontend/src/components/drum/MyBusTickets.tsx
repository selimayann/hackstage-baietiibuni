// Owner: Robert. Biletele mele de autobuz: QR-ul pe care îl scanează șoferul, locul, când ajunge autobuzul
// în stația mea (după GPS sau după orar) și anularea gratuită până cu 2 ore înainte.
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { Button } from '../ui'
import { cancelBus, hhmm, KIND_LABEL, type BusBooking } from './busApi'

export default function MyBusTickets({ items, onChange }: { items: BusBooking[]; onChange: () => void }) {
  const [open, setOpen] = useState<string | null>(items[0]?.code ?? null)
  const [error, setError] = useState<string | null>(null)
  if (!items.length) return null

  const cancel = async (code: string) => {
    setError(null)
    try {
      await cancelBus(code)
      onChange()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Anularea n-a mers.')
    }
  }

  return (
    <section aria-labelledby="biletele-autobuz" className="flex flex-col gap-3">
      <h2 id="biletele-autobuz" className="font-display text-2xl text-ink">Biletele mele de autobuz</h2>
      {items.map((b) => {
        const used = b.status === 'used'
        return (
          <article key={b.code} className={`rounded-2xl bg-surface p-4 ${used ? 'opacity-60' : ''}`}>
            <button type="button" onClick={() => setOpen(open === b.code ? null : b.code)} aria-expanded={open === b.code}
              className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-left">
              <span className="font-display text-2xl text-ink">{b.at ? hhmm(b.at) : 'Oricând'}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink">
                  {b.direction === 'to' ? `${b.stop_name} → NIBIRU` : b.direction === 'back' ? `NIBIRU → ${b.stop_name}` : `${b.stop_name} ↔ NIBIRU`}
                </span>
                <span className="block text-sm text-muted">
                  {b.service_date} · {b.line_name} · {KIND_LABEL[b.kind]}
                  {b.seat ? ` · autobuzul ${b.bus}, locul ${b.seat}` : ''}{b.price !== null && b.price !== undefined ? ` · ${b.price} lei` : ''}
                </span>
              </span>
              {used ? (
                <span className="rounded-full bg-subtle px-3 py-1 text-xs font-semibold text-muted">Folosit</span>
              ) : b.eta && b.eta.minutes <= 120 ? (
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${b.eta.minutes <= 10 ? 'bg-warning-soft text-warning' : 'bg-subtle text-ink'}`}>
                  {b.eta.minutes === 0 ? 'Autobuzul e în stație' : `Ajunge în ${b.eta.minutes} min`}{b.eta.live ? ' · live' : ''}
                </span>
              ) : null}
            </button>
            {open === b.code && !used && b.source === 'cart' && (
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-muted">
                <p className="min-w-0 flex-1">Codul QR e pe pagina biletului: se schimbă la câteva secunde, ca o captură de ecran să nu meargă. Arată-l șoferului când urci.</p>
                <Link to={b.ticket_url!} className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 font-semibold text-on-primary">Arată biletul</Link>
              </div>
            )}
            {open === b.code && !used && b.qr && (
              <div className="mt-4 flex flex-wrap items-end gap-5">
                <div className="rounded-2xl bg-white p-3">
                  <QRCodeSVG value={b.qr} size={168} marginSize={0} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm text-muted">
                  <p>Arată codul șoferului când urci{b.at ? `, la ${b.stop_name}` : ''}. Merge o singură dată.</p>
                  <p className="font-mono text-xs text-faint">{b.code}</p>
                  {b.at && <Button size="sm" variant="secondary" onClick={() => cancel(b.code)}>Anulează (gratuit cu 2 ore înainte)</Button>}
                </div>
              </div>
            )}
          </article>
        )
      })}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </section>
  )
}

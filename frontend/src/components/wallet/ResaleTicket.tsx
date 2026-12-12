// Owner: Alex. Task: docs/team/alex.md, „WAVEZ” P2: 8. Din pagina biletului: „Nu mai pot ajunge: revinde biletul”.
import { Repeat } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { cancelResale, getEvent, getResale, listForResale } from '../../api/client'
import type { ResaleListing, Ticket } from '../../api/types'
import { formatRon } from '../checkout/format'
import { Button, Card, Dialog, Input } from '../ui'
import { useAuth } from '../../state/AuthContext'
import { isNotReady, messageOf } from './backend'
import { demoResale } from './marketDemo'

/** Doar pentru cumpărător și doar pentru un bilet încă valid (vezi TicketView). */
const TRANSFER_FEE_RATE = 0.1
const TRANSFER_FEE_MIN = 10

export default function ResaleTicket({ ticket }: { ticket: Ticket }) {
  const { user } = useAuth()
  const [faceValue, setFaceValue] = useState<number | null>(null)
  const [listing, setListing] = useState<ResaleListing | null>(null)
  const [demo, setDemo] = useState(false)
  const [open, setOpen] = useState(false)
  const [price, setPrice] = useState('')
  const priceNum = Number(price.replace(',', '.')) || 0
  // Taxa de transfer, ca pe server (resale.transfer_fee): 10% din preț, minimum 10 lei, cel mult prețul
  const fee = Math.round(Math.min(priceNum, Math.max(TRANSFER_FEE_MIN, priceNum * TRANSFER_FEE_RATE)) * 100) / 100
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (ticket.event_slug) {
      const ev = await getEvent(ticket.event_slug).catch(() => null)
      const p = ev?.products.find((x) => x.sku === ticket.sku)
      if (p) setFaceValue(p.price_total)
    }
    try {
      const all = await getResale(ticket.event_slug)
      setDemo(false)
      // `ticket_code` vine din PR-ul #87 (Ayan); până atunci potrivim după numele biletului
      const mine = all.filter((l) => l.mine) as (ResaleListing & { ticket_code?: string | null })[]
      setListing(mine.find((l) => l.ticket_code === ticket.code) ?? mine.find((l) => !l.ticket_code && l.product_name === ticket.product_name) ?? null)
    } catch (e) {
      if (isNotReady(e)) {
        setDemo(true)
        setListing(demoResale.forTicket(ticket.code))
      }
    }
  }, [ticket.code, ticket.event_slug, ticket.sku, ticket.product_name])

  useEffect(() => {
    void load()
  }, [load])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const n = Number(price.replace(',', '.'))
    if (!Number.isFinite(n) || n < 1) return setError('Scrie un preț în lei, de cel puțin 1 leu.')
    if (faceValue !== null && n > faceValue) return setError(`Cel mult ${formatRon(faceValue)}, cât a costat biletul la casă.`)
    setBusy(true)
    setError(undefined)
    try {
      const l = demo
        ? demoResale.add(
            { code: ticket.code, product_name: ticket.product_name, event_slug: ticket.event_slug, event_title: ticket.event_title, valid_on: ticket.valid_on },
            n,
            faceValue ?? n,
            user?.first_name ?? 'Tu',
          )
        : await listForResale(ticket.code, n)
      setListing(l)
      setOpen(false)
    } catch (err) {
      setError(messageOf(err, 'Biletul nu a putut fi pus la revânzare.'))
    } finally {
      setBusy(false)
    }
  }

  const withdraw = async () => {
    if (!listing) return
    setBusy(true)
    try {
      if (demo) demoResale.cancel(listing.id)
      else await cancelResale(listing.id)
      setListing(null)
    } finally {
      setBusy(false)
    }
  }

  if (listing)
    return (
      <Card padding="sm" className="space-y-2 px-4 text-sm">
        <p className="flex items-center gap-2 font-semibold text-ink">
          <Repeat className="size-4 text-primary" aria-hidden /> La revânzare cu {formatRon(listing.price)}
        </p>
        {listing.seller_gets !== undefined && (
          <p className="text-ink">
            Primești <strong className="tabular-nums text-price">{formatRon(listing.seller_gets)}</strong>
            {listing.transfer_fee !== undefined && <span className="text-muted"> (taxa de transfer: {formatRon(listing.transfer_fee)})</span>}
          </p>
        )}
        <p className="text-muted">
          Când cineva îl cumpără, biletul acesta se anulează, iar banii ajung în <Link to="/portofel" className="link">portofel</Link>.
          {demo && ' (date de probă)'}
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" to="/revanzare">
            Vezi anunțul
          </Button>
          <Button variant="ghost" size="sm" loading={busy} onClick={withdraw}>
            Retrage
          </Button>
        </div>
      </Card>
    )

  return (
    <>
      <Button
        variant="ghost"
        fullWidth
        icon={<Repeat className="size-4" aria-hidden />}
        onClick={() => {
          setPrice(faceValue !== null ? String(faceValue) : '')
          setError(undefined)
          setOpen(true)
        }}
      >
        Nu mai pot ajunge: revinde biletul
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Revinde biletul"
        description={
          faceValue !== null
            ? `Îl poți vinde cu cel mult ${formatRon(faceValue)}, cât a costat la casă. Cine îl cumpără primește un bilet nou.`
            : 'Îl poți vinde cu cel mult cât l-ai plătit. Cine îl cumpără primește un bilet nou.'
        }
        size="sm"
      >
        <form onSubmit={submit} noValidate className="space-y-4">
          <Input
            id="resale-price"
            label="Prețul tău (lei)"
            type="number"
            inputMode="decimal"
            min={1}
            max={faceValue ?? undefined}
            step="1"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            error={error}
            hint={faceValue !== null ? `Maxim ${formatRon(faceValue)}` : undefined}
          />
          {priceNum > 0 && (
            <p className="rounded-2xl bg-subtle px-4 py-3 text-sm text-muted" aria-live="polite">
              Taxa de transfer și schimbare de nume: <strong className="tabular-nums text-ink">{formatRon(fee)}</strong> · Primești:{' '}
              <strong className="tabular-nums text-price">{formatRon(priceNum - fee)}</strong>
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Renunț
            </Button>
            <Button type="submit" loading={busy}>
              Pune la revânzare
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  )
}

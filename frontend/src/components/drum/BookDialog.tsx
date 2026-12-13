// Owner: Robert. Rezervarea unui loc pe o plecare: alegi felul (scaun rezervat, nerezervat, în picioare) și,
// la rezervat, locul pe schema autobuzului (2 + 2, culoar la mijloc). Plata e simulată (#276: apoi prin coș).
import { useEffect, useState } from 'react'
import { ApiError } from '../../api/client'
import { Button, Dialog } from '../ui'
import { useNavigate } from 'react-router-dom'
import { useCart } from '../../state/CartContext'
import { busRun, getRun, hhmm, KIND_LABEL, type BusKind, type BusRun, type Departure, type Departures } from './busApi'

export default function BookDialog({
  open, onClose, dep, info, stopName, onBooked, initialKind = null, reservedSeats = 20, seats = 45, forChild = null,
}: {
  /** părintele rezervă pentru copilul legat (din pagina Familie): la plată, biletul trece în contul copilului */
  forChild?: { id: number; name: string } | null
  /** câte scaune se rezervă pe autobuz (din /bus/lines) și câte are în total */
  reservedSeats?: number
  seats?: number
  /** felul de loc ales dinainte (de Helios) */
  initialKind?: BusKind | null
  open: boolean
  onClose: () => void
  dep: Departure | null
  info: Departures
  stopName: string
  /** după ce locul a intrat în coș (plata se face la coș, ca la bilete) */
  onBooked: () => void
}) {
  // se deschide de fiecare dată din nou (key în pagină), deci starea pornește curată
  const [kind, setKind] = useState<BusKind>(initialKind ?? (dep && dep.bookable && dep.reserved_left > 0 ? 'reserved' : 'free'))
  const [run, setRun] = useState<BusRun | null>(null)
  const [bus, setBus] = useState(1)
  const [seat, setSeat] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open && dep) getRun(dep.id).then(setRun).catch(() => {})
  }, [open, dep])

  const kinds: { id: BusKind; ok: boolean; note: string }[] = [
    { id: 'reserved', ok: !!dep?.bookable && (dep?.reserved_left ?? 0) > 0, note: dep?.bookable ? `${dep?.reserved_left} libere · locul tău, numerotat` : 'se rezervă până cu o oră înainte' },
    { id: 'free', ok: info.free_left > 0, note: 'orice cursă a zilei, urci dacă e loc' },
    { id: 'standing', ok: info.standing_ok && !!dep?.bookable && (dep?.standing_left ?? 0) > 0, note: info.standing_ok ? `${dep?.standing_left ?? 0} libere · doar pe drum scurt` : 'doar din stațiile la cel mult 30 de minute' },
  ]
  const taken = new Set((run?.taken ?? []).map(([b, s]) => `${b}-${s}`))

  const { addItem } = useCart()
  const navigate = useNavigate()
  // locul intră în coșul comun (#276), cu prețul cu tot cu comisioane; plata se face la coș, ca la bilete
  const pay = async () => {
    setBusy(true)
    setError(null)
    try {
      if (kind === 'free') {
        await addItem(info.sku, 1, { date: info.day, stop: info.stop, kind: 'free' }, forChild?.id)
      } else if (kind === 'standing') {
        // în picioare: primul autobuz al plecării care mai are loc (fiecare autobuz e o cursă în nucleu)
        let added = false
        let last: unknown = null
        for (let k = 1; k <= dep!.buses && !added; k++) {
          try {
            await addItem(info.sku, 1, { date: info.day, time: hhmm(dep!.at), run: busRun(dep!.id, k), stop: info.stop, kind: 'standing' }, forChild?.id)
            added = true
          } catch (e) {
            last = e
            if (!(e instanceof ApiError && e.status === 409)) throw e
          }
        }
        if (!added) throw last
      } else {
        let b = bus
        let s = seat
        if (!s) {
          // fără loc ales: primul liber, din primul autobuz care mai are
          const free = Array.from({ length: run?.buses ?? 1 }, (_, i) => i + 1)
            .flatMap((x) => Array.from({ length: reservedSeats }, (_, j) => [x, j + 1] as const))
            .find(([x, j]) => !taken.has(`${x}-${j}`))
          if (!free) throw new ApiError(409, 'Nu mai sunt scaune rezervabile pe cursa asta.')
          ;[b, s] = free
        }
        await addItem(info.sku, 1, { date: info.day, time: hhmm(dep!.at), run: busRun(dep!.id, b), stop: info.stop, kind: 'seat', seat: String(s) }, forChild?.id)
      }
      onBooked()
      navigate('/cos')
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Rezervarea n-a mers. Încearcă din nou.')
      if (dep) getRun(dep.id).then(setRun).catch(() => {})
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`${dep ? `${info.direction === 'to' ? 'Spre festival' : 'Înapoi'} · ${hhmm(dep.at)}, ${stopName}` : 'Rezervă'}${forChild ? ` · pentru ${forChild.name}` : ''}`}
      description={[
        kind === 'free' ? `Bilet nerezervat pe ${info.day}, pe orice cursă a liniei.` : dep ? `Ajunge la ${hhmm(dep.arrives_at)}.` : '',
        forChild ? `Plătești tu; după plată, biletul ajunge în contul lui ${forChild.name}, cu QR-ul lui de urcare.` : '',
      ].filter(Boolean).join(' ') || undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Renunț</Button>
          <Button loading={busy} disabled={!kinds.find((k) => k.id === kind)?.ok} onClick={pay}>
            {forChild ? `Adaugă în coș pentru ${forChild.name}` : 'Adaugă în coș'} · {info.prices[kind]} lei
          </Button>
        </>
      }
    >
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold text-muted">Ce fel de loc</legend>
        {kinds.map((k) => (
          <label key={k.id} className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 has-[:checked]:border-primary has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 ${kind === k.id ? 'border-primary bg-primary/10' : 'border-line'}`}>
            <input type="radio" name="fel" value={k.id} checked={kind === k.id} disabled={!k.ok} onChange={() => setKind(k.id)} className="accent-[var(--color-primary)]" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-ink">{KIND_LABEL[k.id]}</span>
              <span className="block text-xs text-muted">{k.note}</span>
            </span>
            <span className="font-bold text-ink">{info.prices[k.id]} lei</span>
          </label>
        ))}
      </fieldset>

      {kind === 'reserved' && run && (
        <div className="mt-5">
          {run.buses > 1 && (
            <div className="mb-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Autobuzul">
              {Array.from({ length: run.buses }, (_, i) => i + 1).map((b) => (
                <button key={b} type="button" role="radio" aria-checked={bus === b} onClick={() => { setBus(b); setSeat(null) }}
                  className={`min-h-10 rounded-full px-4 text-sm font-semibold ${bus === b ? 'bg-ink text-canvas' : 'bg-subtle text-muted'}`}>
                  Autobuzul {b}
                </button>
              ))}
            </div>
          )}
          <p className="mb-2 text-sm text-muted">{seat ? `Ai ales locul ${seat}.` : 'Alege locul sau lasă-ne să-ți dăm primul liber.'}</p>
          <div className="rounded-3xl bg-subtle p-3" role="group" aria-label={`Locurile din autobuzul ${bus}`}>
            <div className="mb-2 text-center text-[11px] font-semibold tracking-wide text-faint uppercase">Șofer · față</div>
            <div className="grid grid-cols-[repeat(2,minmax(0,1fr))_0.6fr_repeat(2,minmax(0,1fr))] gap-1.5">
              {Array.from({ length: seats }, (_, i) => i + 1).flatMap((n) => {
                const col = (n - 1) % 4
                const reservable = n <= reservedSeats
                const isTaken = taken.has(`${bus}-${n}`)
                const cell = (
                  <button key={n} type="button" disabled={!reservable || isTaken} onClick={() => setSeat(n)}
                    aria-pressed={seat === n} aria-label={`Locul ${n}${!reservable ? ', nerezervat' : isTaken ? ', ocupat' : ''}`}
                    className={`grid h-9 place-items-center rounded-lg text-xs font-bold ${
                      seat === n ? 'bg-primary text-on-primary' : isTaken ? 'bg-line-strong text-faint line-through' : reservable ? 'bg-surface text-ink hover:bg-primary/20' : 'bg-transparent text-faint ring-1 ring-line'
                    }`}>
                    {n}
                  </button>
                )
                return col === 2 ? [<span key={`a${n}`} aria-hidden="true" />, cell] : [cell]
              })}
            </div>
            <p className="mt-2 text-center text-[11px] text-faint">Locurile {reservedSeats + 1}–{seats} sunt nerezervate · în spate, loc pentru cei în picioare</p>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
    </Dialog>
  )
}

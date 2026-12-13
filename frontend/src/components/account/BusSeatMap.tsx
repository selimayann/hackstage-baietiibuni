// Owner: Ayan. Schița autobuzului pentru șofer: scaunele numerotate, cine e pe fiecare și treptele de ocupare.
// Datele vin din rezervările și scanările lui Robert, prin GET /me/driver/bus (backend/app/core/staff.py).
import { useState } from 'react'
import type { BusLevel, BusSeat, BusView, SeatState } from '../../api/staff'
import { cn } from '../ui'

const SEAT: Record<SeatState, { cls: string; label: string }> = {
  boarded: { cls: 'bg-primary text-on-primary', label: 'A urcat' },
  expected: { cls: 'bg-warning-soft text-warning ring-1 ring-inset ring-warning', label: 'Rezervat, încă n-a urcat' },
  'open-taken': { cls: 'bg-line-strong text-ink', label: 'Ocupat, loc la liber' },
  free: { cls: 'bg-subtle text-muted', label: 'Liber' },
}

const BAR: Record<BusLevel['key'], string> = {
  liber: 'bg-success', 'se-umple': 'bg-primary', 'aproape-plin': 'bg-warning', plin: 'bg-danger',
}

export function LevelBar({ title, level, hint }: { title: string; level: BusLevel; hint?: string }) {
  return (
    <div className="rounded-2xl bg-subtle p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="text-sm text-muted">{level.taken} din {level.total}</p>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line" role="meter" aria-valuemin={0} aria-valuemax={level.total}
        aria-valuenow={Math.min(level.taken, level.total)} aria-label={`${title}: ${level.label}`}>
        <div className={cn('h-full rounded-full transition-all', BAR[level.key])} style={{ width: `${level.percent}%` }} />
      </div>
      <p className="mt-2 text-sm text-ink">{level.label}{hint && <span className="text-muted"> · {hint}</span>}</p>
    </div>
  )
}

function Seat({ seat, picked, onPick }: { seat: BusSeat; picked: boolean; onPick: () => void }) {
  const s = SEAT[seat.state]
  return (
    <button type="button" onClick={onPick} aria-pressed={picked}
      aria-label={`Locul ${seat.n}: ${s.label}${seat.name ? `, ${seat.name}` : ''}`}
      className={cn('flex aspect-square min-h-11 flex-col items-center justify-center rounded-field p-0.5 text-center leading-none transition',
        s.cls, picked && 'outline outline-2 outline-offset-2 outline-ink')}>
      <span className="text-sm font-bold">{seat.n}</span>
      {seat.name && <span className="mt-0.5 w-full truncate text-[10px]">{seat.name}</span>}
    </button>
  )
}

/** `highlight`: locul arătat de la început (Robert, „Modul șofer”: locul celui care tocmai a urcat). */
export default function BusSeatMap({ view, highlight = null }: { view: BusView; highlight?: number | null }) {
  const [picked, setPicked] = useState<number | null>(highlight)
  // rânduri de câte 4 scaune, cu culoar la mijloc; ultimul rând poate fi mai scurt
  const rows: BusSeat[][] = []
  for (let i = 0; i < view.seats.length; i += 4) rows.push(view.seats.slice(i, i + 4))
  const seat = view.seats.find((s) => s.n === picked) ?? null

  return (
    <div className="space-y-4">
      <div className="mx-auto w-full max-w-xs rounded-[2rem] bg-surface p-4 ring-1 ring-line">
        <p className="mb-3 rounded-field bg-subtle py-2 text-center text-xs font-semibold text-muted">Față · șofer</p>
        <div className="space-y-1.5" role="group" aria-label={`Scaunele autobuzului: ${view.seats.length}`}>
          {rows.map((row) => (
            <div key={row[0].n} className="grid grid-cols-[1fr_1fr_0.6fr_1fr_1fr] gap-1.5">
              {[0, 1].map((i) => row[i] ? <Seat key={row[i].n} seat={row[i]} picked={picked === row[i].n} onPick={() => setPicked(row[i].n)} /> : <span key={i} />)}
              <span aria-hidden />
              {[2, 3].map((i) => row[i] ? <Seat key={row[i].n} seat={row[i]} picked={picked === row[i].n} onPick={() => setPicked(row[i].n)} /> : <span key={i} />)}
            </div>
          ))}
        </div>
      </div>

      <p role="status" className="min-h-6 text-center text-sm text-ink">
        {seat ? (
          <>Locul <strong>{seat.n}</strong>: {SEAT[seat.state].label.toLowerCase()}
            {seat.name && <>, <strong>{seat.name}</strong></>}{seat.stop && <>, urcă la {seat.stop}</>}
            {seat.zone === 'open' && seat.state === 'free' && ' (loc la liber, fără număr pe bilet)'}</>
        ) : <span className="text-muted">Atinge un scaun ca să vezi cine stă pe el.</span>}
      </p>

      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted">
        {(Object.keys(SEAT) as SeatState[]).map((k) => (
          <li key={k} className="flex items-center gap-1.5"><span className={cn('size-4 rounded', SEAT[k].cls)} aria-hidden />{SEAT[k].label}</li>
        ))}
      </ul>
      <p className="text-center text-xs text-muted">
        Scaunele 1–{Math.min(view.settings.numbered, view.settings.seats)} se vând cu număr. Pe restul lumea stă la liber: le arătăm ocupate ca număr, nu loc cu loc.
      </p>
    </div>
  )
}

// #210, la intrare: dacă la o poartă e (sau va fi în 15 minute) coadă, spunem pe care poartă să meargă oamenii.
// Datele vin din /live (porțile lui Onete, tipurile din components/festival/gates.ts); aceeași anunțare pleacă și ca notificare către cei cu bilet care
// n-au intrat (core/crowdflow.py, gate_queues). Scris de Robert pentru #210, pe pagina lui Petru.
import { ArrowRight, DoorOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getLive } from '../../api/client'
import { QUEUES, type CrowdLive, type GateQueue } from '../../components/festival/gates'


export default function GateAdvice() {
  const [gates, setGates] = useState<GateQueue[] | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => getLive().then((l) => alive && setGates((l as CrowdLive).gates ?? [])).catch(() => {})
    load()
    const t = window.setInterval(load, 15000)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [])
  if (!gates?.length) return null

  const name = (slug?: string | null) => gates.find((g) => g.slug === slug)?.name ?? slug
  const queued = gates.filter((g) => g.better)

  return (
    <section aria-labelledby="porti-titlu" className="flex flex-col gap-3">
      <h2 id="porti-titlu" className="font-display text-2xl text-ink">Porțile acum</h2>
      {queued.map((g) => {
        const now = g.wait_minutes >= g.forecast_minutes
        return (
          <div key={g.slug} role="status" className="flex flex-wrap items-center gap-3 rounded-2xl bg-warning-soft px-4 py-3">
            <DoorOpen className="size-5 shrink-0 text-warning" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-ink">
              La <strong>{g.name}</strong> {now ? `e coadă acum, cam ${g.wait_minutes} minute` : `se face coadă în 15 minute (cam ${g.forecast_minutes} minute)`}.{' '}
              Mergi la <strong>{name(g.better)}</strong>: e liberă.
            </p>
            <Link to={`/harta?place=${g.better}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-ink px-4 text-sm font-semibold text-canvas">
              Mergi la {name(g.better)} <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        )
      })}
      <ul className="grid gap-2 sm:grid-cols-2">
        {gates.map((g) => (
          <li key={g.slug} className="flex items-center justify-between rounded-2xl bg-surface px-4 py-3 text-sm">
            <span className="font-semibold text-ink">{g.name}</span>
            <span className={g.level === 'ok' ? 'text-success' : g.level === 'busy' ? 'text-warning' : 'text-danger'}>
              {QUEUES[g.level].label} · {g.wait_minutes} min, peste 15 min {g.forecast_minutes} min
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

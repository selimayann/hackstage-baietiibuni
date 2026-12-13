// Owner: Robert. Ecran complet pentru hărți: autobuzele (/drum), „Plan și rute” (toate planetele) și harta 3D.
// Două straturi, ca să meargă peste tot:
// 1. harta acoperă toată pagina (position: fixed), cu buton mare de ieșire; merge pe orice telefon, și pe iPhone;
// 2. unde browserul permite (Chrome pe Android, PC), se cere și ecranul complet al browserului (fără bare).
// `landscape`: planul e lat; pe Android ecranul se rotește singur orizontal cât e harta pe tot ecranul, iar pe
// iPhone (nu are voie aplicația să-l rotească) apare „Rotește telefonul pentru tot planul”.
import { Maximize, Minimize, Smartphone } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

/** Clasele hărții cât e pe tot ecranul. */
export const FULL_CLASS = 'fixed inset-0 z-[80] h-[100dvh] w-screen rounded-none bg-canvas'

type Orientation = { lock?: (o: string) => Promise<void>; unlock?: () => void }
const orientation = () => (typeof screen !== 'undefined' ? (screen.orientation as unknown as Orientation | undefined) : undefined)

export function useMapFullscreen<T extends HTMLElement>({ landscape = false }: { landscape?: boolean } = {}) {
  const ref = useRef<T>(null)
  const [full, setFull] = useState(false)
  const native = useRef(false)
  const [portrait, setPortrait] = useState(false)

  const exit = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    try {
      orientation()?.unlock?.()
    } catch {
      /* nu toate browserele au unlock */
    }
    native.current = false
    setFull(false)
  }, [])

  const enter = useCallback(async () => {
    setFull(true)
    const el = ref.current
    if (el && document.fullscreenEnabled && !document.fullscreenElement) {
      try {
        await el.requestFullscreen({ navigationUI: 'hide' })
        native.current = true
      } catch {
        /* fără ecranul complet al browserului: rămâne harta peste toată pagina */
      }
    }
    if (landscape) await orientation()?.lock?.('landscape').catch(() => {})
  }, [landscape])

  const toggle = useCallback(() => (full ? exit() : void enter()), [full, enter, exit])

  // ieșirea din ecranul complet al browserului (Esc, gestul de înapoi) închide și harta
  useEffect(() => {
    const change = () => {
      if (!document.fullscreenElement && native.current) {
        native.current = false
        setFull(false)
      }
    }
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])

  // pe tot ecranul: pagina din spate nu se derulează, Esc închide, iar harta își recalculează mărimea
  useEffect(() => {
    if (!full) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Esc: în ecranul complet al browserului îl prinde browserul (și ajungem aici prin fullscreenchange); altfel, noi
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && exit()
    window.addEventListener('keydown', onKey)
    const frame = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')))
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
      cancelAnimationFrame(frame)
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')))
    }
  }, [full, exit])

  // planul e lat: pe un telefon ținut vertical, sugerăm rotirea (unde aplicația nu-l poate roti singură)
  useEffect(() => {
    if (!full || !landscape) return
    const mq = window.matchMedia('(orientation: portrait) and (max-width: 900px)')
    const on = () => setPortrait(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [full, landscape])

  return { ref, full, toggle, exit, rotate: full && landscape && portrait }
}

export function FullscreenButton({ full, onClick, className = '' }: { full: boolean; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={full ? 'Ieși din ecran complet' : 'Harta pe tot ecranul'}
      title={full ? 'Ieși din ecran complet (Esc)' : 'Harta pe tot ecranul'}
      className={`grid size-11 place-items-center rounded-full bg-canvas/85 text-ink ring-1 ring-line-strong ring-inset backdrop-blur hover:bg-canvas focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none ${className}`}
    >
      {full ? <Minimize className="size-5" aria-hidden="true" /> : <Maximize className="size-5" aria-hidden="true" />}
    </button>
  )
}

/** Pe un telefon ținut vertical, cât planul e pe tot ecranul. */
export function RotateHint() {
  return (
    <p role="status" className="pointer-events-none absolute inset-x-3 bottom-16 z-20 mx-auto flex max-w-xs items-center justify-center gap-2 rounded-full bg-canvas/90 px-4 py-2 text-center text-sm font-semibold text-ink ring-1 ring-line-strong ring-inset backdrop-blur">
      <Smartphone className="size-4 shrink-0 rotate-90" aria-hidden="true" /> Rotește telefonul pentru tot planul
    </p>
  )
}

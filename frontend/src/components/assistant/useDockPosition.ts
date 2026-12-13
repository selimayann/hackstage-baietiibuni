// Unde stă bula lui Helios pe ecran. Omul o trage cu degetul (sau cu mouse-ul) unde nu-l încurcă: la ridicare se
// lipește de marginea cea mai apropiată (stânga sau dreapta) și rămâne la înălțimea la care a fost lăsată.
// Locul se ține pe telefon (localStorage), deci e același pe toate paginile și la următoarea vizită.
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { DragHandlers } from './pressToTalk'

export interface Dock {
  side: 'left' | 'right'
  /** câți pixeli e ridicată față de locul obișnuit, din colțul de jos */
  lift: number
}

const KEY = 'helios-loc'
const TOP_GAP = 76 // nu urcă peste bara de sus

function load(): Dock {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Dock> | null
    if (d && (d.side === 'left' || d.side === 'right') && typeof d.lift === 'number' && d.lift >= 0) return { side: d.side, lift: d.lift }
  } catch {
    /* fără stocare sau valoare stricată: locul obișnuit */
  }
  return { side: 'right', lift: 0 }
}

/**
 * `dockRef` e containerul fix (bula + eticheta de lângă ea), `buttonRef` e bula. Întoarce locul, dacă se trage acum
 * și handler-ele pentru `usePressToTalk({ drag })`.
 */
export function useDockPosition(dockRef: RefObject<HTMLElement | null>, buttonRef: RefObject<HTMLElement | null>) {
  const [dock, setDock] = useState<Dock>(load)
  const [dragging, setDragging] = useState(false)
  const start = useRef<DOMRect | null>(null)
  // unde era bula pe ecran când a fost lăsată: de acolo alunecă spre locul nou
  const dropped = useRef<{ left: number; top: number } | null>(null)

  const onStart = useCallback(() => {
    start.current = buttonRef.current?.getBoundingClientRect() ?? null
    if (dockRef.current) dockRef.current.style.transition = 'none'
    setDragging(true)
  }, [buttonRef, dockRef])

  const onMove = useCallback(
    (dx: number, dy: number) => {
      if (dockRef.current) dockRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`
    },
    [dockRef],
  )

  const onEnd = useCallback(
    (dx: number, dy: number) => {
      const r = start.current
      start.current = null
      setDragging(false)
      if (!r) {
        if (dockRef.current) dockRef.current.style.transform = ''
        return
      }
      dropped.current = { left: r.left + dx, top: r.top + dy }
      setDock((d) => {
        const base = window.innerHeight - r.bottom - d.lift // cât e de jos locul obișnuit (bara de jos + margine)
        const max = Math.max(0, window.innerHeight - base - r.height - TOP_GAP)
        const next: Dock = {
          side: r.left + dx + r.width / 2 < window.innerWidth / 2 ? 'left' : 'right',
          lift: Math.round(Math.min(max, Math.max(0, d.lift - dy))),
        }
        try {
          localStorage.setItem(KEY, JSON.stringify(next))
        } catch {
          /* fără stocare: locul ține până la reîncărcare */
        }
        return next
      })
    },
    [dockRef],
  )

  // după ce bula s-a ancorat în locul nou: pornește de unde a lăsat-o degetul și alunecă până la margine
  useLayoutEffect(() => {
    const el = dockRef.current
    const from = dropped.current
    dropped.current = null
    if (!el || !from) return
    el.style.transition = 'none'
    el.style.transform = ''
    const now = buttonRef.current?.getBoundingClientRect()
    if (!now || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.style.transform = `translate3d(${from.left - now.left}px, ${from.top - now.top}px, 0)`
    requestAnimationFrame(() => {
      el.style.transition = 'transform 320ms cubic-bezier(0.22, 1.2, 0.36, 1)'
      el.style.transform = ''
    })
  })

  const drag: DragHandlers = { onStart, onMove, onEnd }
  return { dock, dragging, drag }
}

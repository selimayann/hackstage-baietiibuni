// „Ține apăsat ca să vorbești” (#206), pentru bula lui Helios și butonul mare de pe /zirka:
// - atingere scurtă: `onTap` (deschide chatul, ca până acum);
// - ținut apăsat peste HOLD_MS: `onHold` (pornește ascultarea), iar la ridicarea degetului `onRelease` (trimite);
// - tastatura: Space ținut apăsat pe buton face la fel; Enter rămâne clic obișnuit.
import { useRef, type KeyboardEvent, type PointerEvent } from 'react'

const HOLD_MS = 350

export function usePressToTalk({ onTap, onHold, onRelease }: { onTap: () => void; onHold: () => void; onRelease: () => void }) {
  const timer = useRef<number | null>(null)
  const holding = useRef(false)
  const pressed = useRef(false)

  const down = () => {
    pressed.current = true
    holding.current = false
    timer.current = window.setTimeout(() => {
      holding.current = true
      navigator.vibrate?.(15) // un mic tremur: „te ascult”
      onHold()
    }, HOLD_MS)
  }
  const up = () => {
    if (!pressed.current) return
    pressed.current = false
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    if (holding.current) onRelease()
    else onTap()
  }
  const cancel = () => {
    if (!pressed.current) return
    pressed.current = false
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    if (holding.current) onRelease()
  }

  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return
      down()
    },
    onPointerUp: up,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    // altfel, pe telefon, ținutul apăsat deschide meniul de context sau selectează textul
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.repeat) return
      e.preventDefault()
      down()
    },
    onKeyUp: (e: KeyboardEvent) => {
      if (e.key !== ' ') return
      e.preventDefault()
      up()
    },
    // clicul vine doar de la Enter (Space și pointerul trec prin `up`)
    onClick: (e: { detail: number }) => {
      if (e.detail === 0 && !pressed.current) onTap()
    },
  }
}

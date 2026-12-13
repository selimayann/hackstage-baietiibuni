// „Ține apăsat ca să vorbești” (#206), pentru bula lui Helios și butonul mare de pe /zirka:
// - atingere scurtă: `onTap` (deschide chatul, ca până acum);
// - ținut apăsat peste HOLD_MS: `onHold` (pornește ascultarea), iar la ridicarea degetului `onRelease` (trimite);
// - tastatura: Space ținut apăsat pe buton face la fel; Enter rămâne clic obișnuit.
// Atingerea scurtă se dă abia la `click`, nu la ridicarea degetului: pe telefon, `click` vine DUPĂ ce s-a deschis
// fereastra și cădea pe fundalul ei, care o închidea pe loc („Helios nu se deschide”).
import { useRef, type KeyboardEvent, type PointerEvent } from 'react'

const HOLD_MS = 350

export function usePressToTalk({ onTap, onHold, onRelease }: { onTap: () => void; onHold: () => void; onRelease: () => void }) {
  const timer = useRef<number | null>(null)
  const holding = useRef(false)
  const pressed = useRef(false)
  const skipClick = useRef(false) // după un „ținut apăsat”, clicul care urmează nu mai deschide chatul încă o dată

  const down = () => {
    pressed.current = true
    holding.current = false
    timer.current = window.setTimeout(() => {
      holding.current = true
      navigator.vibrate?.(15) // un mic tremur: „te ascult”
      onHold()
    }, HOLD_MS)
  }
  const up = (fromKey = false) => {
    if (!pressed.current) return
    pressed.current = false
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    if (holding.current) {
      skipClick.current = true
      onRelease()
    } else if (fromKey) onTap() // Space: clicul e oprit cu preventDefault, deci deschidem aici
  }
  const cancel = () => {
    if (!pressed.current) return
    pressed.current = false
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    if (holding.current) onRelease()
  }

  return {
    // index.css: fără derulare, meniu de copiere sau selecție cât ții degetul (altfel telefonul tăia microfonul)
    'data-ptt': '',
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return
      down()
    },
    onPointerUp: () => up(),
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
      up(true)
    },
    // clicul deschide chatul: atingere, mouse sau Enter; nu și după un „ținut apăsat”
    onClick: () => {
      if (skipClick.current) {
        skipClick.current = false
        return
      }
      if (!pressed.current) onTap()
    },
  }
}

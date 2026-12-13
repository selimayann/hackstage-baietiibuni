// „Ține apăsat ca să vorbești” (#206), pentru bula lui Helios și butonul mare de pe /zirka:
// - atingere scurtă: `onTap` (deschide chatul, ca până acum);
// - ținut apăsat peste HOLD_MS: `onHold` (pornește ascultarea), iar la ridicarea degetului `onRelease` (trimite);
// - tras cu degetul sau cu mouse-ul înainte să înceapă ascultarea (doar dacă e dat `drag`): butonul se mută pe ecran;
// - tastatura: Space ținut apăsat pe buton face la fel; Enter rămâne clic obișnuit.
// Atingerea scurtă se dă abia la `click`, nu la ridicarea degetului: pe telefon, `click` vine DUPĂ ce s-a deschis
// fereastra și cădea pe fundalul ei, care o închidea pe loc („Helios nu se deschide”).
// Butonul ține pointerul „capturat” cât e apăsat: dacă degetul alunecă de pe el în timp ce vorbești, ascultarea nu se oprește.
import { useRef, type KeyboardEvent, type PointerEvent } from 'react'

const HOLD_MS = 280
const DRAG_PX = 8

export interface DragHandlers {
  onStart: () => void
  /** cât s-a mutat pointerul față de locul în care a apăsat */
  onMove: (dx: number, dy: number) => void
  onEnd: (dx: number, dy: number) => void
}

export function usePressToTalk({
  onTap,
  onHold,
  onRelease,
  drag,
}: {
  onTap: () => void
  onHold: () => void
  onRelease: () => void
  drag?: DragHandlers
}) {
  const timer = useRef<number | null>(null)
  const holding = useRef(false)
  const pressed = useRef(false)
  const dragging = useRef(false)
  const from = useRef({ x: 0, y: 0 })
  const skipClick = useRef(false) // după un „ținut apăsat” sau o mutare, clicul care urmează nu mai deschide chatul

  const clearTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  const skipNextClick = () => {
    skipClick.current = true
    window.setTimeout(() => (skipClick.current = false), 400) // dacă clicul nu mai vine, următoarea atingere merge normal
  }
  const down = () => {
    pressed.current = true
    holding.current = false
    dragging.current = false
    clearTimer()
    timer.current = window.setTimeout(() => {
      holding.current = true
      navigator.vibrate?.(15) // un mic tremur: „te ascult”
      onHold()
    }, HOLD_MS)
  }
  const up = (fromKey = false) => {
    if (!pressed.current) return
    pressed.current = false
    clearTimer()
    if (holding.current) {
      skipNextClick()
      onRelease()
    } else if (fromKey) onTap() // Space: clicul e oprit cu preventDefault, deci deschidem aici
  }
  const cancel = () => {
    if (!pressed.current || dragging.current) return
    pressed.current = false
    clearTimer()
    if (holding.current) onRelease()
  }
  const endDrag = (e: PointerEvent) => {
    pressed.current = false
    dragging.current = false
    skipNextClick()
    drag?.onEnd(e.clientX - from.current.x, e.clientY - from.current.y)
  }

  return {
    // index.css: fără derulare, meniu de copiere sau selecție cât ții degetul (altfel telefonul tăia microfonul)
    'data-ptt': '',
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return
      from.current = { x: e.clientX, y: e.clientY }
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        /* fără captură: merge ca înainte, doar că alunecarea de pe buton oprește ascultarea */
      }
      down()
    },
    onPointerMove: (e: PointerEvent) => {
      if (!pressed.current || !drag) return
      const dx = e.clientX - from.current.x
      const dy = e.clientY - from.current.y
      if (!dragging.current) {
        if (holding.current || Math.hypot(dx, dy) < DRAG_PX) return // deja ascultă, sau doar un tremur al degetului
        dragging.current = true
        clearTimer()
        drag.onStart()
      }
      drag.onMove(dx, dy)
    },
    onPointerUp: (e: PointerEvent) => (dragging.current ? endDrag(e) : up()),
    onPointerCancel: (e: PointerEvent) => (dragging.current ? endDrag(e) : cancel()),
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
    // clicul deschide chatul: atingere, mouse sau Enter; nu și după un „ținut apăsat” sau o mutare
    onClick: () => {
      if (skipClick.current) {
        skipClick.current = false
        return
      }
      if (!pressed.current) onTap()
    },
  }
}

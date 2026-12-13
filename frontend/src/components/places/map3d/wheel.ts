import { useEffect, type RefObject } from 'react'

/**
 * Rotița mouse-ului peste etichetele și butoanele hărții mărește harta, la fel ca peste desen.
 * Altfel, la un zoom rapid, o etichetă ajunge sub cursor și începe să deruleze pagina.
 * Listele care au propria derulare o păstrează.
 */
export function useMapWheel(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const target = e.target as Element
      const list = target.closest('[data-scroll]')
      if (e.defaultPrevented || (list && list.scrollHeight > list.clientHeight)) return
      if (target.tagName !== 'CANVAS' && Math.abs(e.deltaX) > Math.abs(e.deltaY)) return // rândurile de butoane se derulează în lateral
      const canvas = el.querySelector('canvas')
      if (!canvas) return
      e.preventDefault()
      if (target === canvas) return // harta e trasă chiar acum: nu mărim, dar nici pagina nu se mișcă
      const { clientX, clientY, deltaX, deltaY, deltaMode, ctrlKey } = e
      canvas.dispatchEvent(new WheelEvent('wheel', { clientX, clientY, deltaX, deltaY, deltaMode, ctrlKey, cancelable: true }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })
}

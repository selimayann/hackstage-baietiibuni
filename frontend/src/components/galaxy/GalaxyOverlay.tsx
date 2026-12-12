// Owner: Ayan. Toată galaxia, pe tot ecranul, doar când o ceri („Toată galaxia” pe Acasă sau pastila planetei din
// antet, prin /#galaxie). Se închide cu X, cu Escape sau când te muți pe altă planetă.
import { X } from 'lucide-react'
import { useEffect, useRef, type CSSProperties } from 'react'
import type { Planet } from '../../api/types'
import './galaxy.css'
import SolarSystem from './SolarSystem'

export default function GalaxyOverlay({ open, onClose, galaxyName, planets, current, favorites, onChoose, onToggleFavorite, canCreate }: {
  open: boolean
  onClose: () => void
  galaxyName: string | null
  planets: Planet[]
  current: string
  favorites: string[]
  onChoose: (slug: string) => void
  onToggleFavorite: (slug: string) => void
  canCreate?: boolean
}) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden' // pagina de dedesubt nu se derulează cât e galaxia deschisă
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', onKey)
      before?.focus?.()
    }
  }, [open, onClose])

  if (!open || !planets.length) return null
  const color = planets.find((p) => p.slug === current)?.color ?? '#ff3d9a'
  return (
    <div className="gx-overlay gx-space" style={{ '--gc': color } as CSSProperties} role="dialog" aria-modal="true" aria-labelledby="galaxie-titlu">
      <div className="gx-stars gx-stars--far" aria-hidden="true" />
      <div className="gx-stars" aria-hidden="true" />
      <button ref={closeRef} type="button" onClick={onClose} className="gx-overlay-close" aria-label="Închide galaxia">
        <X size={22} aria-hidden="true" />
      </button>
      <SolarSystem galaxyName={galaxyName} planets={planets} current={current} favorites={favorites}
        onChoose={(slug) => { onChoose(slug); onClose() }} onToggleFavorite={onToggleFavorite} canCreate={canCreate} />
    </div>
  )
}

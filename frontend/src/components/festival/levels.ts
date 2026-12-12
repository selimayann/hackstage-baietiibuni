import type { CrowdLevel } from '../../api/types'
import type { BadgeTone } from '../ui/Badge'

/** Aglomerația se spune mereu și în cuvinte, nu doar prin culoare. */
export const LEVELS: Record<CrowdLevel, { label: string; color: string; tone: BadgeTone; hint: string }> = {
  ok: { label: 'Liber', color: '#16a34a', tone: 'success', hint: 'sub 60%' },
  busy: { label: 'Animat', color: '#ca8a04', tone: 'warning', hint: '60–80%' },
  crowded: { label: 'Aglomerat', color: '#ea580c', tone: 'warning', hint: '80–95%' },
  danger: { label: 'Periculos', color: '#dc2626', tone: 'danger', hint: 'peste 95%' },
}

export const LEVEL_IDS = Object.keys(LEVELS) as CrowdLevel[]

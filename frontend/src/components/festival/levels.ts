import type { CrowdLevel } from '../../api/types'
import type { BadgeTone } from '../ui/Badge'

/** Aglomerația se spune mereu și în cuvinte, nu doar prin culoare. */
export const LEVELS: Record<CrowdLevel, { label: string; color: string; tone: BadgeTone; hint: string }> = {
  ok: { label: 'Liber', color: '#16a34a', tone: 'success', hint: 'sub 60%' },
  busy: { label: 'Animat', color: '#ca8a04', tone: 'warning', hint: '60–80%' },
  crowded: { label: 'Aglomerat', color: '#ef4444', tone: 'warning', hint: '80–95%' },
  danger: { label: 'Periculos', color: '#b91c1c', tone: 'danger', hint: 'peste 95%' },
}

/** Cât de tare se vede o zonă pe hartă (#210): liberele aproape transparente, ca să nu acopere harta;
 *  aglomeratele și periculoasele ies în față, iar cele periculoase pulsează (clasa `crowd-pulse` din index.css). */
export const EMPHASIS: Record<CrowdLevel, { fill: number; stroke: number; pulse: boolean }> = {
  ok: { fill: 0.06, stroke: 1.5, pulse: false },
  busy: { fill: 0.14, stroke: 2.5, pulse: false },
  crowded: { fill: 0.38, stroke: 4, pulse: true },
  danger: { fill: 0.5, stroke: 6, pulse: true },
}

export const LEVEL_IDS = Object.keys(LEVELS) as CrowdLevel[]

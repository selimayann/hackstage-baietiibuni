// Owner: Denis. Date de PROBĂ, folosite doar cât timp ruta /family nu e gata în backend (răspunde 404).
// Pagina le marchează clar „date de probă”. Numele sunt fictive.
import type { FamilyMember, GateEvent } from '../../api/types'

const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60000).toISOString()

export const DEMO_EVENTS: GateEvent[] = [
  { id: 'd3', event: 'intrat', gate: 'Poarta 1', at: at(12), fan_name: 'Andrei' },
  { id: 'd2', event: 'iesit', gate: 'Poarta 2', at: at(95), fan_name: 'Andrei' },
  { id: 'd1', event: 'intrat', gate: 'Poarta 1', at: at(260), fan_name: 'Andrei' },
]

export const DEMO_CHILDREN: FamilyMember[] = [
  { user_id: -1, first_name: 'Andrei', last_name: 'Ionescu', relation: 'child', is_minor: true, inside: true, last_event: DEMO_EVENTS[0] },
]

export const DEMO_PARENTS: FamilyMember[] = [
  { user_id: -2, first_name: 'Maria', last_name: 'Ionescu', relation: 'parent', is_minor: false },
]

// Owner: Ayan. Leagă zonele de locație (backend/app/data/zones.json, cu ele lucrează GPS-ul, brățările și poarta)
// de locurile de pe harta 3D a lui Onete. Pe NIBIRU harta are numele reale ale locurilor, deci fiecare zonă
// are un loc-pereche; pe celelalte planete zona și locul au același slug.
import type { LastPlace } from '../../api/types'

/** planeta principală: slug-ul intern a rămas `valuri` */
export const NIBIRU = 'valuri'

const NIBIRU_SPOTS: Record<string, { spot: string; name: string; where: string }> = {
  'intrarea-nord': { spot: 'poarta-vest', name: 'Poarta de acces 1', where: 'la Poarta de acces 1' },
  'fata-scenei': { spot: 'nibiru-arena', name: 'NIBIRU Arena', where: 'în fața NIBIRU Arena' },
  'scena-plajei': { spot: 'central-stage', name: 'NIBIRU Central Stage', where: 'la NIBIRU Central Stage' },
  faleza: { spot: 'plaja', name: 'Plaja Costinești', where: 'pe plajă' },
  camping: { spot: 'camping', name: 'Camping NIBIRU', where: 'în camping' },
  'curtea-cu-nuci': { spot: 'parc-distractii', name: 'Parcul de distracții', where: 'în Parcul de distracții' },
}

/** zona porții (montajul cu ESP32): de aici pornește drumul când nu știm unde e părintele */
export const GATE_ZONE = 'intrarea-nord'

/** Locul de pe harta 3D pentru o zonă. */
export function spotOfZone(planet: string, zone: string | null | undefined): string | null {
  if (!zone) return null
  return planet === NIBIRU ? (NIBIRU_SPOTS[zone]?.spot ?? null) : zone
}

/** Zona unui loc de pe harta 3D; null dacă locul nu e o zonă de locație. */
export function zoneOfSpot(planet: string, spot: string | null | undefined): string | null {
  if (!spot) return null
  if (planet !== NIBIRU) return spot
  return Object.keys(NIBIRU_SPOTS).find((z) => NIBIRU_SPOTS[z].spot === spot) ?? null
}

/** Numele zonei, cum scrie pe harta 3D („NIBIRU Arena”). `fallback` e numele din zones.json. */
export function zoneLabel(planet: string | null | undefined, zone: string | null | undefined, fallback?: string | null): string {
  if (zone && (planet ?? NIBIRU) === NIBIRU && NIBIRU_SPOTS[zone]) return NIBIRU_SPOTS[zone].name
  return fallback ?? zone ?? ''
}

/** „în fața NIBIRU Arena”: zona, gata de pus într-o propoziție. */
export function zonePhrase(planet: string | null | undefined, zone: string | null | undefined, name?: string | null): string {
  if (!zone) return 'în afara zonelor festivalului'
  if ((planet ?? NIBIRU) === NIBIRU && NIBIRU_SPOTS[zone]) return NIBIRU_SPOTS[zone].where
  return `lângă ${name ?? zone}`
}

/** Ultimul loc al cuiva, gata de pus într-o propoziție. */
export function placePhrase(place: LastPlace | null | undefined): string {
  return place ? zonePhrase(place.planet, place.zone, place.zone_name) : 'loc necunoscut'
}

/** Zonele NIBIRU, în ordinea în care le alege omul dintr-o listă. */
export const NIBIRU_ZONES = Object.entries(NIBIRU_SPOTS).map(([zone, v]) => ({ zone, name: v.name }))

/** Planetele cu hartă 3D (cheile din `THEMES`, components/places/map3d/planets.ts). Ținute și aici ca paginile să
 * poată hotărî ce hartă arată fără să încarce harta 3D. O planetă făcută în editor nu are încă hartă 3D. */
export const PLANETS_3D = ['valuri', 'zenit', 'brumar', 'amurg', 'crivat']

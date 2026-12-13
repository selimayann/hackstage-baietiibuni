// Owner: Ayan. Harta 3D a lui Onete (components/places/map3d) cu oamenii pe ea: copilul pe /familie, gașca pe /prieteni.
// Se încarcă lazy (aduce three.js). Merge și fără semnal: locurile NIBIRU sunt în aplicație, iar planetele din muzeu
// se țin minte de la ultima conectare.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { getPlanets } from '../../api/client'
import type { Planet, Zone } from '../../api/types'
import Map3D, { type MapPerson3D } from '../places/map3d/Map3D'
import { spotsFor } from '../places/map3d/planets'
import { NIBIRU, spotOfZone, zoneOfSpot } from './zones'

export interface LivePerson {
  id: string
  name: string
  kind: MapPerson3D['kind']
  /** zona de locație (zones.json); fără ea, omul nu apare pe hartă */
  zone: string | null | undefined
  live?: boolean
  alert?: boolean
  note?: string
}

interface Props {
  planet: string
  /** zonele planetei (GET /zones); pe NIBIRU harta merge și fără ele */
  zones: Zone[]
  people: LivePerson[]
  /** omul urmărit: camera zboară la el */
  focus?: string | null
  onFocus?: (id: string) => void
  /** zona aleasă de om pe hartă („Sunt aici”, „Ne întâlnim aici”) */
  zone?: string | null
  onZone?: (zone: string | null) => void
  /** zona din care se desenează drumul până la omul urmărit sau la zona aleasă */
  routeFrom?: string | null
  /** minutele drumului desenat */
  onMinutes?: (minutes: number | null) => void
  onBroken?: () => void
  className?: string
}

const PLANETS_KEY = 'wavez-planete-harta'
const savedPlanets = (): Planet[] => {
  try {
    return JSON.parse(localStorage.getItem(PLANETS_KEY) ?? '[]') as Planet[]
  } catch {
    return []
  }
}


export default function LiveMap3D({ planet, zones, people, focus, onFocus, zone, onZone, routeFrom, onMinutes, onBroken, className }: Props) {
  const [planets, setPlanets] = useState<Planet[]>(savedPlanets)
  useEffect(() => {
    let alive = true
    getPlanets()
      .then((g) => {
        if (!alive) return
        setPlanets(g.planets)
        localStorage.setItem(PLANETS_KEY, JSON.stringify(g.planets))
      })
      .catch(() => {}) // fără semnal: rămân cele ținute minte
    return () => {
      alive = false
    }
  }, [])

  // lista se reface doar când se schimbă planeta sau datele ei: altfel harta s-ar reconstrui la fiecare cerere
  const zoneKey = zones.filter((z) => z.planet === planet).map((z) => z.slug).join(',')
  const planetKey = planets.map((p) => p.slug).join(',')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const spots = useMemo(() => spotsFor(planet, zones, planets), [planet, zoneKey, planetKey])

  const onMap = useMemo<MapPerson3D[]>(
    () =>
      people.flatMap((p) => {
        const spot = spotOfZone(planet, p.zone)
        return spot && spots.some((s) => s.slug === spot) ? [{ id: p.id, name: p.name, kind: p.kind, spot, live: p.live, alert: p.alert, note: p.note }] : []
      }),
    [people, planet, spots],
  )

  // locul ales cu mâna pe hartă bate omul urmărit, până se schimbă omul
  const [picked, setPicked] = useState<string | null>(null)
  const focusSpot = onMap.find((p) => p.id === focus)?.spot ?? null
  // eslint-disable-next-line react-hooks/set-state-in-effect -- omul urmărit s-a schimbat sau s-a mutat: camera merge la el
  useEffect(() => setPicked(null), [focus, focusSpot])
  const zoneSpot = spotOfZone(planet, zone)
  const selected = picked ?? zoneSpot ?? focusSpot
  const from = spotOfZone(planet, routeFrom)
  // pagina a ales altă zonă (de exemplu din listă): locul apăsat pe hartă nu mai contează
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (zoneSpot) setPicked((p) => (p && p !== zoneSpot ? null : p))
  }, [zoneSpot])

  const zoneSpots = useMemo(
    () => new Set(planet === NIBIRU ? spots.filter((s) => zoneOfSpot(planet, s.slug)).map((s) => s.slug) : spots.filter((s) => s.major).map((s) => s.slug)),
    [planet, spots],
  )
  const select = useCallback(
    (slug: string | null) => {
      setPicked(slug)
      if (onZone) onZone(zoneOfSpot(planet, slug))
    },
    [onZone, planet],
  )

  if (!spots.length) return <p className={className}>Harta apare după prima conectare.</p>
  return (
    <Map3D
      planet={planet}
      spots={spots}
      // doar reperele mari și zonele de locație: pe harta cu oameni, standurile ar acoperi tot
      shown={(s) => !!s.major || zoneSpots.has(s.slug)}
      people={onMap}
      activePerson={focus}
      onPickPerson={onFocus}
      noTour
      selected={selected}
      onSelect={select}
      from={from && from !== selected ? from : null}
      onRoute={onMinutes && ((trip) => onMinutes(trip ? trip.minutes : null))}
      onBroken={onBroken}
      className={className}
    />
  )
}


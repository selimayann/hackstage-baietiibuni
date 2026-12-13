// Owner: Onete. Beach, Please! pentru planul 2D, rute și harta reală (sites.ts).
import { laneLines } from '../../route'
import type { FestivalSite } from '../sites'
import { PLANS } from '../plans'
import { BEACH_LANES } from './lanes'
import { BEACH_LIVE, BEACH_NAMED, BEACH_OVERVIEW, BEACH_ZONES, beachGps, beachSpots } from './places'

export const beachSite: FestivalSite = {
  slug: 'beach-please', title: 'Harta Beach, Please!', hint: 'Caută: tacos, VIP…', plan: PLANS['beach-please']!, spots: beachSpots, gps: beachGps,
  named: BEACH_NAMED, overview: BEACH_OVERVIEW, lines: () => laneLines(BEACH_LANES), zones: BEACH_ZONES, live: BEACH_LIVE,
}

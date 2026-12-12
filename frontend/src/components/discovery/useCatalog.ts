// Owner: Robert. Hook-uri de date pentru descoperire.
// Încearcă API-ul real (client.ts, Ayan). Dacă backend-ul nu răspunde încă, folosește datele de test
// fictive din mockData.ts și marchează rezultatul cu `demo: true`.
import { useEffect, useState } from 'react'
import { ApiError, getArtist, getEvent, getEvents, getFaq, getLocations, search } from '../../api/client'
import type { Artist, EventDetail, EventSummary, Place } from '../../api/types'
import { toDayKey } from './format'
import { MOCK_ARTISTS, MOCK_EVENTS, MOCK_SUMMARIES, toSummary } from './mockData'

export interface Async<T> {
  data: T | null
  loading: boolean
  error: string | null
  /** true când datele vin din fallback-ul local, nu din backend */
  demo: boolean
}

/** backend-ul nu e pornit / ruta nu e implementată încă: proxy-ul Vite dă 404/500/502, fetch-ul aruncă TypeError */
const backendMissing = (e: unknown) =>
  e instanceof TypeError || e instanceof SyntaxError || (e instanceof ApiError && (e.status >= 500 || e.status === 404 || e.status === 405))

function useAsync<T>(load: () => Promise<T>, fallback: () => T | null, deps: unknown[]): Async<T> {
  const [state, setState] = useState<Async<T>>({ data: null, loading: true, error: null, demo: false })
  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true, error: null }))
    load()
      .then((data) => alive && setState({ data, loading: false, error: null, demo: false }))
      .catch((e: unknown) => {
        if (!alive) return
        const fb = backendMissing(e) ? fallback() : null
        if (fb !== null) setState({ data: fb, loading: false, error: null, demo: true })
        else setState({ data: null, loading: false, error: e instanceof Error ? e.message : 'Ceva n-a mers.', demo: false })
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}

export interface EventFilters {
  q?: string
  from?: string
  to?: string
  location?: string
  tag?: string
  /** WAVEZ 2: evenimentele unei planete (valuri, zenit, …) */
  planet?: string
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function filterLocal(list: EventSummary[], f: EventFilters): EventSummary[] {
  return list.filter((e) => {
    if (f.q) {
      const q = norm(f.q)
      const hay = norm([e.title, e.short_description, e.location_name, ...e.tags].join(' '))
      const artists = MOCK_EVENTS.find((x) => x.slug === e.slug)?.artists.map((a) => norm(a.name)).join(' ') ?? ''
      if (!hay.includes(q) && !artists.includes(q)) return false
    }
    if (f.location && e.location_slug !== f.location) return false
    if (f.tag && !e.tags.includes(f.tag)) return false
    if (f.planet && (e.planet ?? 'valuri') !== f.planet) return false
    if (f.from && toDayKey(new Date(e.ends_at)) < f.from) return false
    if (f.to && toDayKey(new Date(e.starts_at)) > f.to) return false
    return true
  })
}

const byStart = (a: EventSummary, b: EventSummary) => a.starts_at.localeCompare(b.starts_at)

export function useEvents(f: EventFilters = {}) {
  return useAsync(
    () => getEvents(f).then((l) => [...l].sort(byStart)),
    () => filterLocal(MOCK_SUMMARIES, f).sort(byStart),
    [f.q, f.from, f.to, f.location, f.tag, f.planet],
  )
}

export function useEvent(slug: string | undefined) {
  return useAsync<EventDetail>(
    () => (slug ? getEvent(slug) : Promise.reject(new ApiError(404, 'Evenimentul nu există.'))),
    () => MOCK_EVENTS.find((e) => e.slug === slug) ?? null,
    [slug],
  )
}

export function useArtist(slug: string | undefined) {
  return useAsync<Artist & { events: EventSummary[] }>(
    () => (slug ? getArtist(slug) : Promise.reject(new ApiError(404, 'Artistul nu există.'))),
    () => {
      const artist = MOCK_ARTISTS.find((x) => x.slug === slug)
      if (!artist) return null
      const events = MOCK_EVENTS.filter((e) => e.artists.some((x) => x.slug === slug)).map(toSummary)
      return { ...artist, events }
    },
    [slug],
  )
}

export type SearchResult = { events: EventSummary[]; artists: Artist[]; places: Place[] }

export function useSearch(q: string) {
  const trimmed = q.trim()
  return useAsync<SearchResult>(
    () => (trimmed.length < 2 ? Promise.resolve({ events: [], artists: [], places: [] }) : search(trimmed)),
    () => ({
      events: filterLocal(MOCK_SUMMARIES, { q: trimmed }),
      artists: MOCK_ARTISTS.filter((x) => norm(x.name).includes(norm(trimmed))),
      places: [],
    }),
    [trimmed],
  )
}

/** debounce simplu pentru input-uri de căutare */
export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** Întrebările frecvente și locațiile (API-ul lui Onete), pentru blocurile de pe Acasă. Fără fallback: blocurile dispar. */
export function useFaqAndLocations() {
  return useAsync(() => Promise.all([getFaq(), getLocations()]), () => null, [])
}

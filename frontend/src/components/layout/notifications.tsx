// Owner: Denis. Notificările din aplicație (docs/API_CONTRACT.md, „Familie, brățară, poartă și notificări”).
// Un singur loc care le primește: pe loc, prin fluxul SSE (`watchNotifications`), cu o cerere
// periodică de rezervă: la 30 s cât timp fluxul merge, la 5 s dacă a căzut. Doar cu fila vizibilă.
// Clopoțelul din antet și pagina /notificari citesc de aici.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError, getNotifications, markNotificationsRead, watchNotifications } from '../../api/client'
import type { AppNotification } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { toast } from '../ui/Toast'

interface NotificationsState {
  items: AppNotification[]
  unread: number
  /** false până la primul răspuns */
  loaded: boolean
  /** ruta nu e gata încă în backend (404) */
  unavailable: boolean
  markRead: (ids?: string[]) => Promise<void>
}

const Ctx = createContext<NotificationsState>({
  items: [],
  unread: 0,
  loaded: false,
  unavailable: false,
  markRead: async () => {},
})

/** fără flux: cererea periodică e singura sursă */
const POLL_MS = 5000
/** anunțat pe `window` la fiecare notificare nouă, ca paginile să-și ceară datele pe loc (de ex. /familie) */
export const NOTIFICATION_EVENT = 'wavez:notification'
const announce = (n: AppNotification) => window.dispatchEvent(new CustomEvent<AppNotification>(NOTIFICATION_EVENT, { detail: n }))
/** cu fluxul pornit, cererea doar împacă starea (citite în altă filă, ceva pierdut la reconectare) */
const BACKUP_POLL_MS = 30000

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [state, setState] = useState<{ for: number | null; items: AppNotification[]; loaded: boolean; unavailable: boolean }>({
    for: null,
    items: [],
    loaded: false,
    unavailable: false,
  })
  // id-urile văzute deja: doar cele noi apar ca toast (nu și cele de la prima încărcare).
  const seen = useRef<Set<string> | null>(null)

  useEffect(() => {
    seen.current = null
    if (userId === null) return
    let alive = true
    let timer: number | undefined
    let streamUp = true
    // Venite pe flux, dar încă absente dintr-o listă cerută: nu le pierdem dacă o cerere pornită
    // înaintea lor se întoarce după ele.
    const pending = new Map<string, AppNotification>()

    const showToast = (n: AppNotification) =>
      toast({ title: n.title, body: n.body, action: n.link ? { to: n.link, label: 'Vezi' } : undefined })

    const tick = async () => {
      window.clearTimeout(timer)
      if (document.visibilityState === 'visible') {
        try {
          const list = await getNotifications()
          if (!alive) return
          if (seen.current) {
            const fresh = list.filter((n) => !n.read && !seen.current!.has(n.id))
            // Cel mult două toast-uri odată, ca să nu acopere ecranul.
            fresh.slice(0, 2).forEach(showToast)
            fresh.forEach(announce)
          }
          const ids = new Set(list.map((n) => n.id))
          for (const id of ids) pending.delete(id)
          const items = [...pending.values(), ...list]
          seen.current = new Set(items.map((n) => n.id))
          setState({ for: userId, items, loaded: true, unavailable: false })
        } catch (e) {
          if (!alive) return
          // 404: backend-ul notificărilor nu e gata. Încercăm mai rar, fără să stricăm pagina.
          const unavailable = e instanceof ApiError && e.status === 404
          setState((s) => ({ for: userId, items: s.for === userId ? s.items : [], loaded: true, unavailable }))
          if (unavailable) {
            timer = window.setTimeout(tick, POLL_MS * 6)
            return
          }
        }
      }
      if (alive) timer = window.setTimeout(tick, streamUp ? BACKUP_POLL_MS : POLL_MS)
    }

    const stopStream = watchNotifications(
      (n) => {
        if (!alive) return
        streamUp = true
        if (seen.current?.has(n.id)) return
        seen.current?.add(n.id)
        pending.set(n.id, n)
        showToast(n)
        announce(n)
        setState((s) => ({
          for: userId,
          items: [n, ...(s.for === userId ? s.items : []).filter((x) => x.id !== n.id)],
          loaded: true,
          unavailable: false,
        }))
      },
      () => {
        // Fluxul nu mai poate fi deschis: revenim la cererea la 5 secunde, începând de acum.
        if (!alive || !streamUp) return
        streamUp = false
        tick()
      },
    )

    const onVisible = () => document.visibilityState === 'visible' && tick()
    tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      stopStream()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId])

  const markRead = useCallback(async (ids?: string[]) => {
    // Optimist: le arătăm citite imediat.
    setState((s) => ({ ...s, items: s.items.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)) }))
    try {
      await markNotificationsRead(ids)
    } catch {
      // Nu e grav: la următoarea cerere vin din nou de la server.
    }
  }, [])

  const value = useMemo<NotificationsState>(() => {
    const items = state.for === userId ? state.items : []
    return {
      items,
      unread: items.filter((n) => !n.read).length,
      loaded: state.for === userId && state.loaded,
      unavailable: state.for === userId && state.unavailable,
      markRead,
    }
  }, [state, userId, markRead])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useNotifications() {
  return useContext(Ctx)
}

/** „acum 3 min”, „ieri, 18:42” */
export function timeAgo(iso: string, now = Date.now()) {
  const d = new Date(iso)
  const s = Math.max(0, Math.round((now - d.getTime()) / 1000))
  if (s < 45) return 'chiar acum'
  if (s < 3600) return `acum ${Math.min(59, Math.round(s / 60))} min`
  const hm = d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })
  if (s < 86400 && new Date(now).getDate() === d.getDate()) return `azi, ${hm}`
  return `${d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })}, ${hm}`
}

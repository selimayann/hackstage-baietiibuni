// Owner: Alex. Leagă paginile de API-ul lui Ayan și cade pe datele de probă doar cât timp ruta lipsește.
import { ApiError } from '../../api/client'

/** 404 sau 501: backend-ul zonei nu e gata încă (vezi client.ts, partea WAVEZ). */
export const isNotReady = (e: unknown) => e instanceof ApiError && (e.status === 404 || e.status === 501)
export const isUnauthorized = (e: unknown) => e instanceof ApiError && e.status === 401
export const messageOf = (e: unknown, fallback = 'Ceva n-a mers. Încearcă din nou.') => (e instanceof Error && e.message ? e.message : fallback)

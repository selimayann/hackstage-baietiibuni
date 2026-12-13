// Owner: Ayan. Contul utilizatorului pentru toată aplicația.
// Oricine are nevoie de utilizatorul logat folosește DOAR useAuth() (ex.: Alex precompletează checkout-ul,
// Denis arată „Contul meu” sau „Intră în cont” în header). Sesiunea e într-un cookie HttpOnly, nu în localStorage.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as apiClient from '../api/client'
import type { AuthResult, RegisterRequest, User } from '../api/types'

interface AuthState {
  /** null = vizitator (sau încă se verifică sesiunea, vezi `loading`) */
  user: User | null
  /** true până aflăm de la server dacă există o sesiune */
  loading: boolean
  /** Dacă rezultatul are needs_verification, urmează pasul cu codul (verify). */
  login: (email: string, password: string) => Promise<AuthResult>
  /** intră dintr-un click într-un cont de demo (doar cu demo-ul pornit pe server) */
  demoLogin: (email: string) => Promise<AuthResult>
  /** șoferul de autobuz intră cu linkul primit de la organizator */
  driverLink: (token: string) => Promise<AuthResult>
  register: (body: RegisterRequest) => Promise<AuthResult>
  verify: (email: string, code: string) => Promise<AuthResult>
  resend: (email: string) => Promise<AuthResult>
  logout: () => Promise<void>
  updateProfile: (body: { first_name: string; last_name: string; phone?: string; birth_date?: string; language?: string; country?: string }) => Promise<User>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    apiClient
      .getMe()
      .then((r) => alive && setUser(r.user))
      .catch(() => {}) // fără backend rămânem vizitator
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  const keep = useCallback((r: AuthResult) => {
    if (r.user) setUser(r.user)
    return r
  }, [])

  // Comenzile făcute ca vizitator din acest browser se leagă de cont imediat ce omul e logat.
  const userId = user?.id
  useEffect(() => {
    if (userId !== undefined) void apiClient.claimKnownOrders(userId).catch(() => {})
  }, [userId])

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      login: (email, password) => apiClient.login(email, password).then(keep),
      demoLogin: (email) => apiClient.demoLogin(email).then(keep),
      driverLink: (token) => apiClient.driverLinkLogin(token).then(keep),
      register: (body) => apiClient.register(body),
      verify: (email, code) => apiClient.verifyCode(email, code).then(keep),
      resend: (email) => apiClient.resendCode(email),
      logout: async () => {
        await apiClient.logout().catch(() => {})
        setUser(null)
      },
      updateProfile: async (body) => {
        const u = await apiClient.updateProfile(body)
        setUser(u)
        return u
      },
    }),
    [user, loading, keep],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth trebuie folosit în interiorul <AuthProvider>')
  return ctx
}

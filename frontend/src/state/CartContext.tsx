// Owner: Ayan. Starea coșului pentru toată aplicația.
// Robert (butoane „Adaugă”), Onete (camping/mese/padel), Petru (acțiunile asistentului) și Alex (coș/checkout)
// folosesc DOAR useCart(); nu țin coșul în altă parte.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import * as apiClient from '../api/client'
import { useAuth } from './AuthContext'
import type { Cart, Selection } from '../api/types'

const STORAGE_KEY = 'cart_id'

interface CartState {
  cart: Cart | null
  loading: boolean
  error: string | null
  itemCount: number
  /** `forUserId`: copilul legat de cont pentru care se cumpără (biletul trece la el la plată) */
  addItem: (sku: string, qty: number, selection?: Selection, forUserId?: number) => Promise<Cart>
  updateItem: (uid: string, qty: number) => Promise<void>
  removeItem: (uid: string) => Promise<void>
  applyCoupon: (code: string) => Promise<void>
  removeCoupon: () => Promise<void>
  setInsurance: (selected: boolean) => Promise<void>
  extendHold: () => Promise<void>
  /** după checkout reușit sau când asistentul trimite un coș actualizat */
  replaceCart: (cart: Cart | null) => void
  refresh: () => Promise<void>
}

const CartContext = createContext<CartState | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const replaceCart = useCallback((c: Cart | null) => {
    setCart(c)
    if (c) localStorage.setItem(STORAGE_KEY, c.id)
    else localStorage.removeItem(STORAGE_KEY)
  }, [])

  const ensureCart = useCallback(async (): Promise<Cart> => {
    if (cart) return cart
    const c = await apiClient.createCart()
    replaceCart(c)
    return c
  }, [cart, replaceCart])

  const refresh = useCallback(async () => {
    const id = localStorage.getItem(STORAGE_KEY)
    if (!id) return
    try {
      replaceCart(await apiClient.getCart(id))
    } catch (e) {
      // 404 = coșul a expirat sau e al altui cont: pornim cu unul gol. Fără semnal, îl păstrăm pe cel de pe ecran.
      if ((e as { status?: number }).status === 404) replaceCart(null)
    }
  }, [replaceCart])

  const run = useCallback(
    async (fn: () => Promise<Cart>) => {
      setLoading(true)
      setError(null)
      try {
        const c = await fn()
        replaceCart(c)
        return c
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Eroare necunoscută')
        if ((e as { status?: number }).status === 404) void refresh() // coșul a expirat sau nu mai e al acestui cont
        throw e
      } finally {
        setLoading(false)
      }
    },
    [replaceCart, refresh],
  )

  // Coșul unui cont răspunde doar acelui cont. La intrarea în cont, coșul de vizitator devine al contului;
  // la ieșire sau la alt cont, serverul răspunde 404 și pornim cu un coș gol.
  const { user } = useAuth()
  const userId = user?.id ?? null
  useEffect(() => {
    void refresh()
  }, [refresh, userId])

  const value: CartState = {
    cart,
    loading,
    error,
    itemCount: cart?.items.reduce((n, i) => n + i.qty, 0) ?? 0,
    addItem: async (sku, qty, selection, forUserId) => {
      const c = await ensureCart()
      return run(() => apiClient.addCartItem(c.id, sku, qty, selection, forUserId))
    },
    updateItem: async (uid, qty) => {
      if (cart) await run(() => apiClient.updateCartItem(cart.id, uid, qty))
    },
    removeItem: async (uid) => {
      if (cart) await run(() => apiClient.removeCartItem(cart.id, uid))
    },
    applyCoupon: async (code) => {
      if (cart) await run(() => apiClient.applyCoupon(cart.id, code))
    },
    removeCoupon: async () => {
      if (cart) await run(() => apiClient.removeCoupon(cart.id))
    },
    setInsurance: async (selected) => {
      if (cart) await run(() => apiClient.setCartInsurance(cart.id, selected))
    },
    extendHold: async () => {
      if (cart) await run(() => apiClient.extendHold(cart.id))
    },
    replaceCart,
    refresh,
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart trebuie folosit în <CartProvider>')
  return ctx
}

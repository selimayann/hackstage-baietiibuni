// Owner: Alex. CartContext încarcă coșul salvat asincron; până atunci `cart` e null.
// Fără asta, coșul ar clipi „gol” la reîncărcarea paginii.
import { useEffect, useState } from 'react'
import { useCart } from '../../state/CartContext'

export function useCartReady(): boolean {
  const { cart } = useCart()
  const [timedOut, setTimedOut] = useState(false)
  const hasSaved = typeof localStorage !== 'undefined' && !!localStorage.getItem('cart_id')
  useEffect(() => {
    if (cart || !hasSaved) return
    const id = window.setTimeout(() => setTimedOut(true), 4000)
    return () => window.clearTimeout(id)
  }, [cart, hasSaved])
  return !!cart || !hasSaved || timedOut
}

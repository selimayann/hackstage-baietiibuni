// Owner: Alex. Starea portofelului pentru o pagină: API-ul real, sau datele de probă cât timp ruta lipsește.
import { useCallback, useEffect, useState } from 'react'
import { getWallet, getWalletMenu, payFromWallet, refundWallet, topUpWallet } from '../../api/client'
import type { Wallet, WalletMenuItem } from '../../api/types'
import { useAuth } from '../../state/AuthContext'
import { isNotReady, isUnauthorized } from './backend'
import { DEMO_MENU, demoWallet } from './demo'

type Status = 'loading' | 'ready' | 'guest' | 'error'

export function useWallet() {
  const { user, loading: authLoading } = useAuth()
  const [status, setStatus] = useState<Status>('loading')
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [menu, setMenu] = useState<WalletMenuItem[]>([])
  const [demo, setDemo] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const canBuyAlcohol = !(user?.is_minor ?? false)
  const userId = user?.id ?? null

  const load = useCallback(async () => {
    if (userId === null) return // vizitator: starea se deduce mai jos, fără cerere
    try {
      // În paralel: meniul e public și nu depinde de portofel (un drum dus-întors mai puțin pe rețele lente).
      const [w, m] = await Promise.all([getWallet(), getWalletMenu().catch(() => [])])
      setWallet(w)
      setDemo(false)
      setMenu(m)
      setStatus('ready')
    } catch (e) {
      if (isNotReady(e)) {
        setDemo(true)
        setWallet(demoWallet.get(canBuyAlcohol))
        setMenu(DEMO_MENU)
        setStatus('ready')
      } else if (isUnauthorized(e)) setStatus('guest')
      else {
        setError(e)
        setStatus('error')
      }
    }
  }, [userId, canBuyAlcohol])

  useEffect(() => {
    if (!authLoading) void load()
  }, [authLoading, load])

  const run = async (real: () => Promise<Wallet>, fake: () => Wallet) => {
    const w = demo ? fake() : await real()
    setWallet(w)
    return w
  }

  return {
    status: (!authLoading && userId === null ? 'guest' : status) as Status,
    wallet,
    menu,
    demo,
    error,
    reload: load,
    topUp: (amount: number, forUserId?: number) => run(() => topUpWallet(amount, forUserId), () => demoWallet.topUp(canBuyAlcohol, amount)),
    pay: (sku: string, qty = 1) => run(() => payFromWallet(sku, qty), () => demoWallet.pay(canBuyAlcohol, sku, qty)),
    refund: () => run(() => refundWallet(), () => demoWallet.refund(canBuyAlcohol)),
  }
}

// Owner: Alex. Task: docs/team/alex.md, „WAVEZ” P2: 10. Copiii legați de contul părintelui, cu soldul portofelului lor.
import { useCallback, useEffect, useState } from 'react'
import { getFamily } from '../../api/client'
import type { FamilyMember } from '../../api/types'

/**
 * `enabled` = utilizatorul e logat. Cererea pornește odată cu portofelul, nu după el.
 * Fără familie (sau dacă ruta nu răspunde) lista rămâne goală și selectorul nu apare.
 */
export function useChildren(enabled: boolean) {
  const [children, setChildren] = useState<FamilyMember[]>([])

  const reload = useCallback(async () => {
    if (!enabled) return
    try {
      const family = await getFamily()
      setChildren(family.filter((m) => m.relation === 'child'))
    } catch {
      setChildren([])
    }
  }, [enabled])

  useEffect(() => {
    void reload()
  }, [reload])

  return { children: enabled ? children : [], reload }
}

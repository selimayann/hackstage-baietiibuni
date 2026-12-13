// Owner: Onete. Pe telefon, șirul de butoane se derulează singur până la cel ales.
import { useEffect, useRef } from 'react'

export function useActiveInView<T extends HTMLElement>(...when: unknown[]) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const row = ref.current
    const on = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (row && on) row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - on.offsetWidth) / 2
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, when)
  return ref
}

// Owner: Denis. Aplicația fără semnal: înregistrează service worker-ul (public/sw.js) și arată o bandă
// când telefonul nu are rețea. Biletele, programul și harta deschise înainte merg din memoria telefonului.
import { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'

/** O singură dată, după încărcare, ca să nu încetinească prima afișare. Doar în producție: în dev ar servi fișiere vechi. */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const go = () => navigator.serviceWorker.register('/sw.js').catch(() => {})
  if (document.readyState === 'complete') go()
  else window.addEventListener('load', go, { once: true })
}

function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  return online
}

export function OfflineBanner() {
  const online = useOnline()
  if (online) return null
  return (
    // Jos, deasupra barei de pe telefon: nu acoperă antetul și nu împinge pagina (fără layout shift).
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(var(--bottom-nav-h,0px)+0.75rem)] z-50 mx-auto flex w-fit max-w-xl items-center gap-2 rounded-card bg-slate-900/95 px-4 py-2.5 text-sm font-semibold text-warning shadow-2xl ring-1 ring-warning/40 backdrop-blur"
    >
      <WifiOff aria-hidden="true" className="size-4 shrink-0" />
      <span>Fără semnal. Vezi ultimele date salvate: biletele, programul și harta deschise înainte merg.</span>
    </div>
  )
}

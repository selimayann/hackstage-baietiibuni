// Owner: Alex. Paginile de fan (coș, checkout, bilete, portofel, puncte, reduceri, presale, revânzare)
// nu au rost pentru conturile de organizator și de artist: ei văd în loc un mesaj care îi trimite la uneltele lor.
import { Gauge, Mic2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, EmptyState } from '../ui'
import { useAuth } from '../../state/AuthContext'

export default function FanOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (user?.role !== 'organizer' && user?.role !== 'artist') return <>{children}</>
  const organizer = user.role === 'organizer'
  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <EmptyState
        level={1}
        icon={organizer ? <Gauge className="size-7" /> : <Mic2 className="size-7" />}
        title="Pagina asta e pentru fani"
        description={
          organizer
            ? 'Contul de organizator nu cumpără bilete și nu are portofel sau puncte. Uneltele tale sunt în tabloul live și la reduceri.'
            : 'Contul de artist nu cumpără bilete și nu are portofel sau puncte. Fanii tăi te așteaptă în studio.'
        }
        action={
          organizer ? (
            <div className="flex flex-wrap justify-center gap-2">
              <Button to="/organizator">Tabloul live</Button>
              <Button to="/organizator/reduceri" variant="secondary">
                Reducerile pentru fani
              </Button>
            </div>
          ) : (
            <Button to="/studio">Studioul tău</Button>
          )
        }
      />
    </section>
  )
}
